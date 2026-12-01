import { UnauthorizedError } from '@domain/errors/unauthorized-error';
import { ITokenService } from '@domain/gateways/ITokenService';
import { IRefreshTokenRepository } from '@domain/repositories/IRefreshTokenRepository';
import { SessionIssuer, SessionTokens } from './SessionIssuer';

const INVALID_TOKEN_MESSAGE = 'Refresh token inválido ou expirado';

export class RefreshSessionUseCase {
  constructor(
    private readonly refreshTokenRepository: IRefreshTokenRepository,
    private readonly tokenService: ITokenService,
    private readonly sessionIssuer: SessionIssuer,
  ) {}

  async execute(refreshToken: string): Promise<SessionTokens> {
    const stored = await this.refreshTokenRepository.findByHash(
      this.tokenService.hashRefreshToken(refreshToken),
    );
    if (!stored) throw new UnauthorizedError(INVALID_TOKEN_MESSAGE);

    if (stored.revokedAt) return this.rejectReuse(stored.trainerId);

    if (stored.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedError(INVALID_TOKEN_MESSAGE);
    }

    // Rotação: cada refresh token vale uma única vez
    const revoked = await this.refreshTokenRepository.revoke(stored.id);
    if (!revoked) return this.rejectReuse(stored.trainerId);

    return this.sessionIssuer.issue(stored.trainerId);
  }

  // Um token já usado reapareceu: pode ter sido roubado, então todas as
  // sessões do treinador são encerradas
  private async rejectReuse(trainerId: number): Promise<never> {
    await this.refreshTokenRepository.revokeAllByTrainerId(trainerId);
    throw new UnauthorizedError(INVALID_TOKEN_MESSAGE);
  }
}
