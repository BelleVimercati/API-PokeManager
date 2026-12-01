// Primeiro import: carrega e valida o .env antes de qualquer outro módulo
import { env } from '@main/config/env';
import { prisma } from '@infrastructure/database/prisma/client';
import { createApp } from '@main/app';
import { makeProductionDependencies } from '@main/dependencies';

const app = createApp(makeProductionDependencies(env));

const server = app.listen(env.PORT, () => {
  console.log(`PokéManager API rodando em http://localhost:${env.PORT}`);
});

// A cada deploy a plataforma envia SIGTERM: termina as requisições em
// andamento e fecha a conexão com o banco antes de sair
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => {
    server.close(() => {
      void prisma.$disconnect().finally(() => process.exit(0));
    });
  });
}
