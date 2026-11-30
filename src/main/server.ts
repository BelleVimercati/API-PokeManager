// Primeiro import: carrega e valida o .env antes de qualquer outro módulo
import { env } from '@main/config/env';
import { createApp } from '@main/app';
import { makeProductionDependencies } from '@main/dependencies';

const app = createApp(makeProductionDependencies(env));

app.listen(env.PORT, () => {
  console.log(`PokéManager API rodando em http://localhost:${env.PORT}`);
});
