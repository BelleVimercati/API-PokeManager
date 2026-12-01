import { Trainer } from '@domain/entities/Trainer';
import { ConflictError } from '@domain/errors/conflict-error';
import { IPasswordHasher } from '@domain/gateways/IPasswordHasher';
import { IPgTrainerRepository } from '@domain/repositories/IPgTrainerRepository';

interface RegisterTrainerDTO {
  name: string;
  email: string;
  password: string;
  specialty?: string;
}

export class RegisterTrainerUseCase {
  constructor(
    private readonly trainerRepository: IPgTrainerRepository,
    private readonly passwordHasher: IPasswordHasher,
  ) {}

  async execute(data: RegisterTrainerDTO): Promise<Trainer> {
    const existing = await this.trainerRepository.findByEmail(data.email);
    if (existing) {
      throw new ConflictError(
        'Já existe um Treinador cadastrado com este e-mail.',
      );
    }

    // Os campos são copiados um a um: o cliente não escolhe o próprio papel
    return this.trainerRepository.create(
      new Trainer({
        name: data.name,
        email: data.email,
        specialty: data.specialty ?? null,
        passwordHash: await this.passwordHasher.hash(data.password),
        role: 'TRAINER',
      }),
    );
  }
}
