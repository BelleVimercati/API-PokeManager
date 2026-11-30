import { RequestHandler } from 'express';
import { Role } from '@domain/entities/Role';
import { ForbiddenError } from '@domain/errors/forbidden-error';
import { getAuth } from './authenticate';

// RBAC: deve vir depois do authenticate na rota
export const authorize = (
  ...allowedRoles: readonly Role[]
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): RequestHandler<any> => {
  return (req, _res, next) => {
    if (!allowedRoles.includes(getAuth(req).role)) {
      throw new ForbiddenError();
    }
    next();
  };
};
