import { isStaff, Role } from '@domain/entities/Role';
import { Trainer } from '@domain/entities/Trainer';
import { ForbiddenError } from '@domain/errors/forbidden-error';
import { NotFoundError } from '@domain/errors/not-found-error';
import { IPgTrainerRepository } from '@domain/repositories/IPgTrainerRepository';
import { IRefreshTokenRepository } from '@domain/repositories/IRefreshTokenRepository';

interface ChangeTrainerRoleDTO {
  actor: { id: number; role: Role };
  targetId: number;
  role: Role;
}

export class ChangeTrainerRoleUseCase {
  constructor(
    private readonly trainerRepository: IPgTrainerRepository,
    private readonly refreshTokenRepository: IRefreshTokenRepository,
  ) {}

  async execute({
    actor,
    targetId,
    role,
  }: ChangeTrainerRoleDTO): Promise<Trainer> {
    if (!isStaff(actor.role)) throw new ForbiddenError();

    // Impede, por exemplo, que o último ADMIN se rebaixe por engano
    if (actor.id === targetId) {
      throw new ForbiddenError('Você não pode alterar o próprio papel');
    }

    const target = await this.trainerRepository.findById(targetId);
    if (!target) throw new NotFoundError('Treinador');

    // Evita escalada de privilégio: só um ADMIN cria ou altera um ADMIN
    if (actor.role !== 'ADMIN' && [target.role, role].includes('ADMIN')) {
      throw new ForbiddenError(
        'Apenas um ADMIN pode conceder ou remover ADMIN',
      );
    }

    await this.trainerRepository.updateRole(targetId, role);
    // O treinador precisa fazer login de novo com o novo papel
    await this.refreshTokenRepository.revokeAllByTrainerId(targetId);

    return (await this.trainerRepository.findById(targetId))!;
  }
}
