import { LoginUseCase } from '@application/use-cases/Auth/LoginUseCase';
import { LogoutUseCase } from '@application/use-cases/Auth/LogoutUseCase';
import { RefreshSessionUseCase } from '@application/use-cases/Auth/RefreshSessionUseCase';
import { RegisterTrainerUseCase } from '@application/use-cases/Auth/RegisterTrainerUseCase';
import { SessionIssuer } from '@application/use-cases/Auth/SessionIssuer';
import { AuthController } from '@infrastructure/http/controllers/AuthController';
import { Dependencies } from '@main/dependencies';

export function makeAuthController({
  trainerRepository,
  refreshTokenRepository,
  passwordHasher,
  tokenService,
  refreshTokenTtlDays,
}: Dependencies): AuthController {
  const sessionIssuer = new SessionIssuer(
    tokenService,
    refreshTokenRepository,
    refreshTokenTtlDays,
  );

  return new AuthController(
    new RegisterTrainerUseCase(trainerRepository, passwordHasher),
    new LoginUseCase(trainerRepository, passwordHasher, sessionIssuer),
    new RefreshSessionUseCase(
      refreshTokenRepository,
      tokenService,
      sessionIssuer,
    ),
    new LogoutUseCase(refreshTokenRepository, tokenService),
  );
}
