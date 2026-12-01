import { randomUUID } from 'node:crypto';
import {
  IRefreshTokenRepository,
  RefreshTokenRecord,
} from '@domain/repositories/IRefreshTokenRepository';

export class InMemoryRefreshTokenRepository implements IRefreshTokenRepository {
  public items: RefreshTokenRecord[] = [];

  async create(data: {
    trainerId: number;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void> {
    this.items.push({ id: randomUUID(), revokedAt: null, ...data });
  }

  async findByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    const item = this.items.find((token) => token.tokenHash === tokenHash);
    return item ? { ...item } : null;
  }

  async revoke(id: string): Promise<boolean> {
    const item = this.items.find((token) => token.id === id);
    if (!item || item.revokedAt) return false;
    item.revokedAt = new Date();
    return true;
  }

  async revokeAllByTrainerId(trainerId: number): Promise<void> {
    for (const item of this.items) {
      if (item.trainerId === trainerId) item.revokedAt ??= new Date();
    }
  }
}
