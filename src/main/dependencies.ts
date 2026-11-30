import { IPasswordHasher } from '@domain/gateways/IPasswordHasher';
import { IPokeApiGateway } from '@domain/gateways/IPokeApiGateway';
import { ITokenService } from '@domain/gateways/ITokenService';
import { IPgTrainerRepository } from '@domain/repositories/IPgTrainerRepository';
import { IPokemonRepository } from '@domain/repositories/IPokemonRepository';
import { IRefreshTokenRepository } from '@domain/repositories/IRefreshTokenRepository';
import { PrismaPokemonRepository } from '@infrastructure/database/prisma/prismaPokemon.repository';
import { PrismaTrainerRepository } from '@infrastructure/database/prisma/prismaTrainers.repository';
import { PrismaRefreshTokenRepository } from '@infrastructure/database/prisma/prismaRefreshToken.repository';
import { SecurityConfig } from '@infrastructure/http/middlewares/security';
import { Argon2PasswordHasher } from '@infrastructure/providers/argon2-password-hasher';
import { JwtTokenService } from '@infrastructure/providers/jwt-token-service';
import { makePokeApiGateway } from '@main/factories/makePokeApiGateway.factory';
import { Env } from '@main/config/env-schema';

// Tudo que a aplicação precisa de fora. Os testes de rota trocam por memória.
export interface Dependencies {
  trainerRepository: IPgTrainerRepository;
  pokemonRepository: IPokemonRepository;
  refreshTokenRepository: IRefreshTokenRepository;
  pokeApiGateway: IPokeApiGateway;
  passwordHasher: IPasswordHasher;
  tokenService: ITokenService;
  refreshTokenTtlDays: number;
  security: SecurityConfig;
}

export function makeProductionDependencies(env: Env): Dependencies {
  return {
    trainerRepository: new PrismaTrainerRepository(),
    pokemonRepository: new PrismaPokemonRepository(),
    refreshTokenRepository: new PrismaRefreshTokenRepository(),
    pokeApiGateway: makePokeApiGateway(env.USE_EXTERNAL_API),
    passwordHasher: new Argon2PasswordHasher(),
    tokenService: new JwtTokenService(
      env.JWT_SECRET,
      env.ACCESS_TOKEN_TTL_SECONDS,
    ),
    refreshTokenTtlDays: env.REFRESH_TOKEN_TTL_DAYS,
    security: {
      isProduction: env.NODE_ENV === 'production',
      corsOrigins: env.CORS_ORIGINS,
      rateLimitWindowMinutes: env.RATE_LIMIT_WINDOW_MINUTES,
      rateLimitMax: env.RATE_LIMIT_MAX,
      authRateLimitMax: env.AUTH_RATE_LIMIT_MAX,
      trustProxyHops: env.TRUST_PROXY_HOPS,
    },
  };
}
