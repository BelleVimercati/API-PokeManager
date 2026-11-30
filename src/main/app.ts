import { readFileSync } from 'node:fs';
import path from 'node:path';
import express, { Express } from 'express';
import swaggerUi from 'swagger-ui-express';
import { NotFoundError } from '@domain/errors/not-found-error';
import { authenticate } from '@infrastructure/http/middlewares/authenticate';
import { errorHandler } from '@infrastructure/http/middlewares/errorHandler';
import {
  limiter,
  securityHeaders,
} from '@infrastructure/http/middlewares/security';
import { authRoutes } from '@infrastructure/http/routes/auth.routes';
import { meRoutes } from '@infrastructure/http/routes/me.routes';
import { pokedexRoutes } from '@infrastructure/http/routes/pokedex.routes';
import { trainerRoutes } from '@infrastructure/http/routes/trainers.routes';
import { Dependencies } from '@main/dependencies';
import { makeAuthController } from '@main/factories/makeAuthController.factory';
import { makeCaptureController } from '@main/factories/makeCaptureController.factory';
import { makePokedexController } from '@main/factories/makePokedexController.factory';
import { makeTrainerController } from '@main/factories/makeTrainerController.factory';

const openapiPath = path.join(
  __dirname,
  '../infrastructure/http/docs/openapi.json',
);

export function createApp(dependencies: Dependencies): Express {
  const { security, tokenService, trainerRepository } = dependencies;
  const openapiDocument = JSON.parse(readFileSync(openapiPath, 'utf-8'));
  const requireAuth = authenticate(tokenService, trainerRepository);
  const captureController = makeCaptureController(dependencies);

  const app = express();
  app.set('trust proxy', security.trustProxyHops);

  // A ordem importa: cabeçalhos e limite de requisições antes de ler o corpo
  app.use(securityHeaders(security));
  // Usada pelo Docker e pela hospedagem para saber se a API está no ar. Fica
  // fora do rate limit e não consulta o banco, para não mantê-lo acordado
  app.get('/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });
  app.get('/', (_req, res) => res.redirect('/api/docs'));
  app.use(
    '/api/v1',
    limiter(security.rateLimitWindowMinutes, security.rateLimitMax),
  );
  // Limite mais rígido contra força bruta em login e cadastro
  app.use(
    '/api/v1/auth',
    limiter(security.rateLimitWindowMinutes, security.authRateLimitMax),
  );
  app.use(express.json({ limit: '10kb' }));

  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapiDocument));
  app.use('/api/v1/auth', authRoutes(makeAuthController(dependencies)));
  app.use('/api/v1/me', meRoutes(captureController, requireAuth));
  app.use(
    '/api/v1/pokedex',
    pokedexRoutes(makePokedexController(dependencies)),
  );
  app.use(
    '/api/v1/trainers',
    trainerRoutes(
      makeTrainerController(dependencies),
      captureController,
      requireAuth,
    ),
  );
  // Nenhuma rota casou: responde 404 em JSON em vez do HTML padrão do Express
  app.use((_req, _res, next) => {
    next(new NotFoundError('Rota', 'Rota não encontrada'));
  });
  app.use(errorHandler);

  return app;
}
