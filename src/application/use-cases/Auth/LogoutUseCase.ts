import { ITokenService } from '@domain/gateways/ITokenService';
import { IRefreshTokenRepository } from '@domain/repositories/IRefreshTokenRepository';

export class LogoutUseCase {
  constructor(
    private readonly refreshTokenRepository: IRefreshTokenRepository,
    private readonly tokenService: ITokenService,
  ) {}

  // Token desconhecido não gera erro: o resultado desejado já está garantido
  async execute(refreshToken: string): Promise<void> {
    const stored = await this.refreshTokenRepository.findByHash(
      this.tokenService.hashRefreshToken(refreshToken),
    );
    if (stored) await this.refreshTokenRepository.revoke(stored.id);
  }
}
