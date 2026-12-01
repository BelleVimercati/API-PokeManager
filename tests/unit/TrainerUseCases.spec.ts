import { beforeEach, describe, expect, it } from 'vitest';
import { GetTrainerByIdUseCase } from '@application/use-cases/Trainer/GetTrainerByIdUseCase';
import { UpdateTrainerUseCase } from '@application/use-cases/Trainer/UpdateTrainerUseCase';
import { Trainer } from '@domain/entities/Trainer';
import { ConflictError } from '@domain/errors/conflict-error';
import { ForbiddenError } from '@domain/errors/forbidden-error';
import { NotFoundError } from '@domain/errors/not-found-error';
import { InMemoryTrainerRepository } from '@infrastructure/database/in-memory/InMemoryTrainerRepository';

describe('Casos de uso de Treinador', () => {
  let repository: InMemoryTrainerRepository;
  let update: UpdateTrainerUseCase;

  beforeEach(() => {
    repository = new InMemoryTrainerRepository();
    update = new UpdateTrainerUseCase(repository);
  });

  const create = (name: string) =>
    repository.create(
      new Trainer({
        name,
        email: `${name}@pokemon.com`,
        specialty: null,
        passwordHash: 'hash',
        role: 'GYM_LEADER',
      }),
    );

  it('atualiza o perfil sem apagar a senha nem o papel', async () => {
    const ash = await create('ash');

    const updated = await update.execute({
      id: ash.id!,
      actor: { id: ash.id!, role: ash.role },
      name: 'Ash Ketchum',
    });

    expect(updated.name).toBe('Ash Ketchum');
    expect(updated.email).toBe('ash@pokemon.com');
    expect(updated.passwordHash).toBe('hash');
    expect(updated.role).toBe('GYM_LEADER');
  });

  it('permite que um ADMIN atualize outro treinador', async () => {
    const ash = await create('ash');

    const updated = await update.execute({
      id: ash.id!,
      actor: { id: 999, role: 'ADMIN' },
      specialty: 'Elétrico',
    });

    expect(updated.specialty).toBe('Elétrico');
  });

  it('impede que um GYM_LEADER atualize outro treinador', async () => {
    const ash = await create('ash');

    await expect(
      update.execute({
        id: ash.id!,
        actor: { id: 999, role: 'GYM_LEADER' },
        name: 'Outro',
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('não permite usar o e-mail de outro treinador', async () => {
    const ash = await create('ash');
    await create('misty');

    await expect(
      update.execute({
        id: ash.id!,
        actor: { id: ash.id!, role: 'TRAINER' },
        email: 'misty@pokemon.com',
      }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it.each([
    [
      'ao atualizar',
      () => update.execute({ id: 999, actor: { id: 999, role: 'TRAINER' } }),
    ],
    ['ao buscar', () => new GetTrainerByIdUseCase(repository).execute(999)],
  ])('lança NotFoundError %s um treinador inexistente', async (_n, action) => {
    await expect(action()).rejects.toBeInstanceOf(NotFoundError);
  });
});
