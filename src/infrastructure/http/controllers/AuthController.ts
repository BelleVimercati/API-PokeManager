import { Request, Response } from 'express';
import { LoginUseCase } from '@application/use-cases/Auth/LoginUseCase';
import { LogoutUseCase } from '@application/use-cases/Auth/LogoutUseCase';
import { RefreshSessionUseCase } from '@application/use-cases/Auth/RefreshSessionUseCase';
import { RegisterTrainerUseCase } from '@application/use-cases/Auth/RegisterTrainerUseCase';
import { SessionTokens } from '@application/use-cases/Auth/SessionIssuer';
import { toTrainerResponse } from '@infrastructure/http/dtos/trainer-response.dto';
import {
  LoginRequestDTO,
  RefreshTokenRequestDTO,
  RegisterRequestDTO,
} from '@infrastructure/http/schemas/auth-schemas';

export class AuthController {
  constructor(
    private readonly registerTrainerUseCase: RegisterTrainerUseCase,
    private readonly loginUseCase: LoginUseCase,
    private readonly refreshSessionUseCase: RefreshSessionUseCase,
    private readonly logoutUseCase: LogoutUseCase,
  ) {}

  async register(req: Request, res: Response): Promise<Response> {
    // O corpo já foi validado pelo registerSchema
    const trainer = await this.registerTrainerUseCase.execute(
      req.body as RegisterRequestDTO,
    );
    return res.status(201).json({
      message: 'Trainer registered successfully',
      data: toTrainerResponse(trainer, {
        id: trainer.id!,
        role: trainer.role,
      }),
    });
  }

  async login(req: Request, res: Response): Promise<Response> {
    const { trainer, ...tokens } = await this.loginUseCase.execute(
      req.body as LoginRequestDTO,
    );
    return res.status(200).json({
      data: {
        ...this.toTokenResponse(tokens),
        trainer: toTrainerResponse(trainer, {
          id: trainer.id!,
          role: trainer.role,
        }),
      },
    });
  }

  async refresh(req: Request, res: Response): Promise<Response> {
    const { refreshToken } = req.body as RefreshTokenRequestDTO;
    const tokens = await this.refreshSessionUseCase.execute(refreshToken);
    return res.status(200).json({ data: this.toTokenResponse(tokens) });
  }

  async logout(req: Request, res: Response): Promise<Response> {
    const { refreshToken } = req.body as RefreshTokenRequestDTO;
    await this.logoutUseCase.execute(refreshToken);
    return res.status(204).send();
  }

  private toTokenResponse(tokens: SessionTokens) {
    return {
      tokenType: 'Bearer',
      accessToken: tokens.accessToken,
      expiresIn: tokens.expiresIn,
      refreshToken: tokens.refreshToken,
    };
  }
}
