import { IPgTrainerRepository } from '@domain/repositories/IPgTrainerRepository';
import { Trainer } from '@domain/entities/Trainer';
import { Role } from '@domain/entities/Role';
import { ForbiddenError } from '@domain/errors/forbidden-error';
import { NotFoundError } from '@domain/errors/not-found-error';
import { ConflictError } from '@domain/errors/conflict-error';

interface UpdateTrainerDTO {
  id: number;
  // Quem está fazendo a alteração (vem do token, não do corpo)
  actor: { id: number; role: Role };
  name?: string;
  email?: string;
  specialty?: string;
}

export class UpdateTrainerUseCase {
  constructor(private readonly trainerRepository: IPgTrainerRepository) {}

  async execute(data: UpdateTrainerDTO): Promise<Trainer> {
    // Só o próprio dono ou um ADMIN altera o perfil
    if (data.actor.id !== data.id && data.actor.role !== 'ADMIN') {
      throw new ForbiddenError();
    }

    const existingTrainer = await this.trainerRepository.findById(data.id);

    if (!existingTrainer) {
      throw new NotFoundError('Treinador');
    }

    if (data.email && data.email !== existingTrainer.email) {
      const trainerWithEmail = await this.trainerRepository.findByEmail(
        data.email,
      );
      if (trainerWithEmail && trainerWithEmail.id !== existingTrainer.id) {
        throw new ConflictError(
          'Já existe um Treinador cadastrado com este e-mail.',
        );
      }
    }

    const updatedTrainer = new Trainer({
      id: existingTrainer.id,
      name: data.name ?? existingTrainer.name,
      email: data.email ?? existingTrainer.email,
      specialty: data.specialty ?? existingTrainer.specialty,
      // Esta rota não altera credenciais nem papel
      passwordHash: existingTrainer.passwordHash,
      role: existingTrainer.role,
    });

    await this.trainerRepository.update(updatedTrainer);
    return updatedTrainer;
  }
}
