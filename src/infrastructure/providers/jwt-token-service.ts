import { createHash, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { UnauthorizedError } from '@domain/errors/unauthorized-error';
import { ITokenService } from '@domain/gateways/ITokenService';

const ALGORITHM = 'HS256';
const ISSUER = 'pokemanager-api';
const AUDIENCE = 'pokemanager-client';

export class JwtTokenService implements ITokenService {
  constructor(
    private readonly secret: string,
    public readonly accessTokenTtlSeconds: number,
  ) {}

  signAccessToken(trainerId: number): string {
    return jwt.sign({}, this.secret, {
      algorithm: ALGORITHM,
      expiresIn: this.accessTokenTtlSeconds,
      subject: String(trainerId),
      issuer: ISSUER,
      audience: AUDIENCE,
    });
  }

  verifyAccessToken(token: string): { trainerId: number } {
    try {
      const payload = jwt.verify(token, this.secret, {
        // Lista fixa: um token com "alg: none" ou outro algoritmo é recusado
        algorithms: [ALGORITHM],
        issuer: ISSUER,
        audience: AUDIENCE,
      });
      const trainerId = typeof payload === 'string' ? NaN : Number(payload.sub);
      if (Number.isInteger(trainerId) && trainerId > 0) {
        return { trainerId };
      }
    } catch {
      // O motivo exato não é informado ao cliente
    }
    throw new UnauthorizedError('Token inválido ou expirado');
  }

  generateRefreshToken(): string {
    return randomBytes(32).toString('base64url');
  }

  // SHA-256 basta aqui: o token é aleatório e longo, diferente de uma senha
  hashRefreshToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
