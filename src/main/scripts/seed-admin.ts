// Cria o primeiro ADMIN. Sem ele, ninguém conseguiria promover outros.
import { env } from '@main/config/env';
import { RegisterTrainerUseCase } from '@application/use-cases/Auth/RegisterTrainerUseCase';
import { prisma } from '@infrastructure/database/prisma/client';
import { registerSchema } from '@infrastructure/http/schemas/auth-schemas';
import { makeProductionDependencies } from '@main/dependencies';

async function main(): Promise<void> {
  const parsed = registerSchema.safeParse({
    name: 'Administrador',
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
  });
  if (!parsed.success) {
    throw new Error(
      'Defina ADMIN_EMAIL (válido) e ADMIN_PASSWORD (8 a 128 caracteres)',
    );
  }

  const { trainerRepository, passwordHasher } = makeProductionDependencies(env);
  const { email, password } = parsed.data;
  let trainer = await trainerRepository.findByEmail(email);

  if (!trainer) {
    trainer = await new RegisterTrainerUseCase(
      trainerRepository,
      passwordHasher,
    ).execute(parsed.data);
  } else if (
    // Só promove uma conta existente se a senha conferir: outra pessoa pode
    // ter se cadastrado antes com este e-mail
    !trainer.passwordHash ||
    !(await passwordHasher.verify(trainer.passwordHash, password))
  ) {
    throw new Error(
      'Já existe uma conta com este e-mail e a senha não confere. Nada foi alterado.',
    );
  }

  await trainerRepository.updateRole(trainer.id!, 'ADMIN');
  console.log(`Treinador ${trainer.id} agora é ADMIN`);
}

main()
  .catch((error: Error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
