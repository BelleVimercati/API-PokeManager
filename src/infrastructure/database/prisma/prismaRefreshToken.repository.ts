import {
  IRefreshTokenRepository,
  RefreshTokenRecord,
} from '@domain/repositories/IRefreshTokenRepository';
import { prisma } from './client';

export class PrismaRefreshTokenRepository implements IRefreshTokenRepository {
  async create(data: {
    trainerId: number;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void> {
    await prisma.refreshToken.create({ data });
  }

  async findByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    return prisma.refreshToken.findUnique({ where: { tokenHash } });
  }

  async revoke(id: string): Promise<boolean> {
    // O filtro revokedAt: null garante que só uma requisição consegue revogar
    const { count } = await prisma.refreshToken.updateMany({
      where: { id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return count === 1;
  }

  async revokeAllByTrainerId(trainerId: number): Promise<void> {
    await prisma.refreshToken.updateMany({
      where: { trainerId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}
