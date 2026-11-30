import { RequestHandler, Router } from 'express';
import { STAFF_ROLES } from '@domain/entities/Role';
import { CaptureController } from '@infrastructure/http/controllers/CaptureController';
import { TrainerController } from '@infrastructure/http/controllers/TrainerController';
import { authorize } from '@infrastructure/http/middlewares/authorize';
import { validateRequest } from '@infrastructure/http/middlewares/validate-request';
import {
  changeRoleSchema,
  trainerIdParamsSchema,
  trainerIdRouteParamsSchema,
  updateTrainerSchema,
} from '@infrastructure/http/schemas/trainer-schemas';

export function trainerRoutes(
  trainerController: TrainerController,
  captureController: CaptureController,
  requireAuth: RequestHandler,
): Router {
  const router = Router();
  router.use(requireAuth);

  router.get('/', (req, res) => trainerController.list(req, res));
  router.get(
    '/:id',
    validateRequest({ params: trainerIdParamsSchema }),
    (req, res) => trainerController.getById(req, res),
  );
  router.put(
    '/:id',
    validateRequest({
      params: trainerIdParamsSchema,
      body: updateTrainerSchema,
    }),
    (req, res) => trainerController.update(req, res),
  );
  router.patch(
    '/:id/role',
    authorize(...STAFF_ROLES),
    validateRequest({ params: trainerIdParamsSchema, body: changeRoleSchema }),
    (req, res) => trainerController.changeRole(req, res),
  );
  router.get(
    '/:trainerId/team',
    validateRequest({ params: trainerIdRouteParamsSchema }),
    (req, res) => captureController.getTeam(req, res),
  );

  return router;
}
