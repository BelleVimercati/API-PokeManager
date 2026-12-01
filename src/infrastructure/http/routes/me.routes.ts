import { RequestHandler, Router } from 'express';
import { CaptureController } from '@infrastructure/http/controllers/CaptureController';
import { validateRequest } from '@infrastructure/http/middlewares/validate-request';
import {
  captureIdParamsSchema,
  capturePokemonSchema,
} from '@infrastructure/http/schemas/trainer-schemas';

// Rotas do treinador autenticado: o id vem sempre do token
export function meRoutes(
  controller: CaptureController,
  requireAuth: RequestHandler,
): Router {
  const router = Router();
  router.use(requireAuth);

  router.get('/team', (req, res) => controller.getMyTeam(req, res));
  router.post(
    '/team/catch',
    validateRequest({ body: capturePokemonSchema }),
    (req, res) => controller.capture(req, res),
  );
  router.delete(
    '/team/:captureId',
    validateRequest({ params: captureIdParamsSchema }),
    (req, res) => controller.release(req, res),
  );

  return router;
}
