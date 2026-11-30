import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LoginUseCase } from '@application/use-cases/Auth/LoginUseCase';
import { LogoutUseCase } from '@application/use-cases/Auth/LogoutUseCase';
import { RefreshSessionUseCase } from '@application/use-cases/Auth/RefreshSessionUseCase';
import { RegisterTrainerUseCase } from '@application/use-cases/Auth/RegisterTrainerUseCase';
import { SessionIssuer } from '@application/use-cases/Auth/SessionIssuer';
import { ConflictError } from '@domain/errors/conflict-error';
import { UnauthorizedError } from '@domain/errors/unauthorized-error';
import { InMemoryRefreshTokenRepository } from '@infrastructure/database/in-memory/InMemoryRefreshTokenRepository';
import { InMemoryTrainerRepository } from '@infrastructure/database/in-memory/InMemoryTrainerRepository';
import { Argon2PasswordHasher } from '@infrastructure/providers/argon2-password-hasher';
import { JwtTokenService } from '@infrastructure/providers/jwt-token-service';
import { createTrainer } from './helpers';

const credentials = { email: 'ash@pokemon.com', password: 'pikachu123' };

describe('Autenticação', () => {
  let trainers: InMemoryTrainerRepository;
  let tokens: InMemoryRefreshTokenRepository;
  let hasher: Argon2PasswordHasher;
  let register: RegisterTrainerUseCase;
  let login: LoginUseCase;
  let refresh: RefreshSessionUseCase;
  let logout: LogoutUseCase;

  beforeEach(() => {
    trainers = new InMemoryTrainerRepository();
    tokens = new InMemoryRefreshTokenRepository();
    hasher = new Argon2PasswordHasher();
    const tokenService = new JwtTokenService('s'.repeat(32), 900);
    const issuer = new SessionIssuer(tokenService, tokens, 7);

    register = new RegisterTrainerUseCase(trainers, hasher);
    login = new LoginUseCase(trainers, hasher, issuer);
    refresh = new RefreshSessionUseCase(tokens, tokenService, issuer);
    logout = new LogoutUseCase(tokens, tokenService);
  });

  const registerAsh = () => register.execute({ name: 'Ash', ...credentials });

  it('salva a senha como hash argon2id, com papel TRAINER', async () => {
    const trainer = await registerAsh();

    expect(trainer.passwordHash).toMatch(/^\$argon2id\$/);
    expect(trainer.passwordHash).not.toContain(credentials.password);
    expect(trainer.role).toBe('TRAINER');
  });

  it('não cadastra dois treinadores com o mesmo e-mail', async () => {
    await registerAsh();

    await expect(registerAsh()).rejects.toBeInstanceOf(ConflictError);
  });

  it('emite os tokens e guarda só o hash do refresh token', async () => {
    await registerAsh();

    const session = await login.execute(credentials);

    expect(session.accessToken.split('.')).toHaveLength(3);
    expect(tokens.items[0].tokenHash).toHaveLength(64);
    expect(tokens.items[0].tokenHash).not.toBe(session.refreshToken);
  });

  it.each([
    ['senha errada', { ...credentials, password: 'errada123' }],
    ['e-mail inexistente', { ...credentials, email: 'x@pokemon.com' }],
  ])('rejeita login com %s', async (_name, input) => {
    await registerAsh();
    const verify = vi.spyOn(hasher, 'verify');

    await expect(login.execute(input)).rejects.toThrow(
      'E-mail ou senha inválidos',
    );
    // O hash é sempre comparado, exista ou não o e-mail
    expect(verify).toHaveBeenCalledOnce();
  });

  it('rejeita login de treinador antigo, sem senha', async () => {
    const legacy = await createTrainer(trainers);

    await expect(
      login.execute({ email: legacy.email ?? 'a@b.com', password: 'x' }),
    ).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('troca o refresh token a cada renovação', async () => {
    await registerAsh();
    const first = await login.execute(credentials);

    const second = await refresh.execute(first.refreshToken);

    expect(second.refreshToken).not.toBe(first.refreshToken);
  });

  it('encerra todas as sessões se um token usado reaparecer', async () => {
    await registerAsh();
    const first = await login.execute(credentials);
    const second = await refresh.execute(first.refreshToken);

    await expect(refresh.execute(first.refreshToken)).rejects.toBeInstanceOf(
      UnauthorizedError,
    );
    await expect(refresh.execute(second.refreshToken)).rejects.toBeInstanceOf(
      UnauthorizedError,
    );
  });

  it('rejeita refresh token expirado', async () => {
    await registerAsh();
    const session = await login.execute(credentials);
    tokens.items[0].expiresAt = new Date(Date.now() - 1000);

    await expect(refresh.execute(session.refreshToken)).rejects.toBeInstanceOf(
      UnauthorizedError,
    );
  });

  it('invalida o refresh token no logout', async () => {
    await registerAsh();
    const session = await login.execute(credentials);

    await logout.execute(session.refreshToken);

    await expect(refresh.execute(session.refreshToken)).rejects.toBeInstanceOf(
      UnauthorizedError,
    );
  });
});
