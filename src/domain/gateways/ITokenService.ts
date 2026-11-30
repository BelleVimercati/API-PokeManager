export interface ITokenService {
  readonly accessTokenTtlSeconds: number;
  signAccessToken(trainerId: number): string;
  // Lança UnauthorizedError se o token for inválido ou estiver expirado
  verifyAccessToken(token: string): { trainerId: number };
  generateRefreshToken(): string;
  hashRefreshToken(token: string): string;
}
