import { z } from 'zod';
import { ROLES } from '@domain/entities/Role';

export const emailSchema = z
  .string({ error: 'O e-mail é obrigatório' })
  .trim()
  .toLowerCase()
  .pipe(
    z
      .email('O e-mail deve ser válido')
      .max(150, 'O e-mail deve ter no máximo 150 caracteres'),
  );

export const profileSchema = z.object({
  name: z
    .string({ error: 'O nome é obrigatório' })
    .trim()
    .min(3, 'O nome deve ter no mínimo 3 caracteres')
    .max(100, 'O nome deve ter no máximo 100 caracteres'),
  specialty: z
    .string({ error: 'A especialidade deve ser um texto' })
    .trim()
    .min(1, 'A especialidade não pode ser vazia')
    .max(100, 'A especialidade deve ter no máximo 100 caracteres')
    .optional(),
});

export const updateTrainerSchema = profileSchema
  .extend({ email: emailSchema })
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    error: 'Pelo menos um campo deve ser fornecido para atualização',
  });

export const changeRoleSchema = z.object({
  role: z.enum(ROLES, { error: `O papel deve ser ${ROLES.join(', ')}` }),
});

export const trainerIdParamsSchema = z.object({
  id: z.coerce
    .number({ error: 'O id do treinador deve ser um número' })
    .int('O id do treinador deve ser um número inteiro')
    .positive('O id do treinador deve ser um número inteiro positivo'),
});

export const trainerIdRouteParamsSchema = z.object({
  trainerId: z.coerce
    .number()
    .int()
    .positive('O id do treinador deve ser um número inteiro positivo'),
});

export const captureIdParamsSchema = z.object({
  captureId: z.uuid('O id da captura deve ser um UUID válido'),
});

export const capturePokemonSchema = z.object({
  name: z
    .string({ error: 'O nome do Pokémon é obrigatório' })
    .trim()
    .min(1, 'O nome do Pokémon não pode ser vazio')
    .toLowerCase(),
});

export type UpdateTrainerRequestDTO = z.infer<typeof updateTrainerSchema>;
export type ChangeRoleRequestDTO = z.infer<typeof changeRoleSchema>;
export type CapturePokemonRequestDTO = z.infer<typeof capturePokemonSchema>;
