import { Request, RequestHandler } from 'express';
import { UnauthorizedError } from '@domain/errors/unauthorized-error';
import { ITokenService } from '@domain/gateways/ITokenService';
import { IPgTrainerRepository } from '@domain/repositories/IPgTrainerRepository';

const BEARER_PATTERN = /^Bearer ([^\s]+)$/i;

export const authenticate = (
  tokenService: ITokenService,
  trainerRepository: IPgTrainerRepository,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): RequestHandler<any> => {
  return async (req, _res, next) => {
    const match = BEARER_PATTERN.exec(req.headers.authorization ?? '');
    if (!match) {
      throw new UnauthorizedError(
        'Envie o cabeçalho Authorization: Bearer <token>',
      );
    }

    const { trainerId } = tokenService.verifyAccessToken(match[1]);

    // O papel vem do banco, não do token: um rebaixamento ou uma conta
    // excluída valem já na próxima requisição
    const trainer = await trainerRepository.findById(trainerId);
    if (!trainer) throw new UnauthorizedError('Token inválido ou expirado');

    req.auth = { id: trainerId, role: trainer.role };
    next();
  };
};

export function getAuth(req: Pick<Request, 'auth'>) {
  if (!req.auth) throw new UnauthorizedError();
  return req.auth;
}
