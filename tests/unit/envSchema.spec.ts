import { describe, expect, it } from 'vitest';
import { envSchema, EXAMPLE_JWT_SECRET } from '@main/config/env-schema';

const valid = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
  JWT_SECRET: 'x'.repeat(32),
};

describe('envSchema', () => {
  it('aplica os valores padrão e converte os tipos', () => {
    const env = envSchema.parse({ ...valid, USE_EXTERNAL_API: 'false' });

    expect(env.PORT).toBe(3333);
    expect(env.USE_EXTERNAL_API).toBe(false);
    expect(env.CORS_ORIGINS).toEqual(['http://localhost:3000']);
  });

  it('separa várias origens do CORS', () => {
    const env = envSchema.parse({
      ...valid,
      CORS_ORIGINS: 'http://a.com, http://b.com',
    });

    expect(env.CORS_ORIGINS).toEqual(['http://a.com', 'http://b.com']);
  });

  it.each([
    ['sem DATABASE_URL', { DATABASE_URL: undefined }],
    ['sem JWT_SECRET', { JWT_SECRET: undefined }],
    ['com JWT_SECRET curto', { JWT_SECRET: 'curto' }],
    ['com PORT inválida', { PORT: 'abc' }],
    ['com CORS curinga', { CORS_ORIGINS: '*' }],
  ])('rejeita configuração %s', (_name, override) => {
    expect(envSchema.safeParse({ ...valid, ...override }).success).toBe(false);
  });

  it('rejeita o segredo de exemplo em produção', () => {
    const result = envSchema.safeParse({
      ...valid,
      NODE_ENV: 'production',
      JWT_SECRET: EXAMPLE_JWT_SECRET,
    });

    expect(result.success).toBe(false);
  });
});
