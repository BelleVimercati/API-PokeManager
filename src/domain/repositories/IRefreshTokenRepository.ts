export interface RefreshTokenRecord {
  id: string;
  trainerId: number;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
}

export interface IRefreshTokenRepository {
  create(data: {
    trainerId: number;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void>;
  findByHash(tokenHash: string): Promise<RefreshTokenRecord | null>;
  // Operação atômica: retorna false se o token já estava revogado
  revoke(id: string): Promise<boolean>;
  revokeAllByTrainerId(trainerId: number): Promise<void>;
}
