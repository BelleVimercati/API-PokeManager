import { defineConfig } from 'vitest/config';
import base from './vitest.config';

// Exige um banco indicado explicitamente: assim o teste nunca usa por engano
// o DATABASE_URL do .env
const databaseUrl = process.env.E2E_DATABASE_URL;
if (!databaseUrl) {
  throw new Error(
    'Defina E2E_DATABASE_URL com um banco de teste, já com as migrations aplicadas',
  );
}

export default defineConfig({
  resolve: base.resolve,
  test: {
    include: ['tests/e2e/**/*.spec.ts'],
    testTimeout: 20_000,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: databaseUrl,
      JWT_SECRET: 'segredo-usado-somente-nos-testes-e2e-000000',
      USE_EXTERNAL_API: 'false',
      AUTH_RATE_LIMIT_MAX: '1000',
    },
  },
});
