import { Router } from 'express';
import { AuthController } from '@infrastructure/http/controllers/AuthController';
import { validateRequest } from '@infrastructure/http/middlewares/validate-request';
import {
  loginSchema,
  refreshTokenSchema,
  registerSchema,
} from '@infrastructure/http/schemas/auth-schemas';

export function authRoutes(controller: AuthController): Router {
  const router = Router();

  // Respostas com tokens não podem ficar em cache
  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  router.post(
    '/register',
    validateRequest({ body: registerSchema }),
    (req, res) => controller.register(req, res),
  );
  router.post('/login', validateRequest({ body: loginSchema }), (req, res) =>
    controller.login(req, res),
  );
  router.post(
    '/refresh',
    validateRequest({ body: refreshTokenSchema }),
    (req, res) => controller.refresh(req, res),
  );
  router.post(
    '/logout',
    validateRequest({ body: refreshTokenSchema }),
    (req, res) => controller.logout(req, res),
  );

  return router;
}
