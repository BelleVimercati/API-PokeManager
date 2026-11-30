import { ITokenService } from '@domain/gateways/ITokenService';
import { IRefreshTokenRepository } from '@domain/repositories/IRefreshTokenRepository';

export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

const DAY_IN_MS = 24 * 60 * 60 * 1000;

// Emite o par de tokens usado no login e na renovação
export class SessionIssuer {
  constructor(
    private readonly tokenService: ITokenService,
    private readonly refreshTokenRepository: IRefreshTokenRepository,
    private readonly refreshTokenTtlDays: number,
  ) {}

  async issue(trainerId: number): Promise<SessionTokens> {
    const refreshToken = this.tokenService.generateRefreshToken();

    await this.refreshTokenRepository.create({
      trainerId,
      tokenHash: this.tokenService.hashRefreshToken(refreshToken),
      expiresAt: new Date(Date.now() + this.refreshTokenTtlDays * DAY_IN_MS),
    });

    return {
      accessToken: this.tokenService.signAccessToken(trainerId),
      refreshToken,
      expiresIn: this.tokenService.accessTokenTtlSeconds,
    };
  }
}
