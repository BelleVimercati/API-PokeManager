import { Router } from 'express';
import { PokedexController } from '@infrastructure/http/controllers/PokedexController';
import { validateRequest } from '@infrastructure/http/middlewares/validate-request';
import { searchPokedexQuerySchema } from '@infrastructure/http/schemas/pokedex-schemas';

export function pokedexRoutes(controller: PokedexController): Router {
  const router = Router();

  router.get(
    '/search',
    validateRequest({ query: searchPokedexQuerySchema }),
    (req, res) => controller.search(req, res),
  );

  return router;
}
