import { z } from 'zod';
import { emailSchema, profileSchema } from './trainer-schemas';

// O máximo evita gastar CPU calculando o hash de textos enormes
const passwordSchema = z
  .string({ error: 'A senha é obrigatória' })
  .max(128, 'A senha deve ter no máximo 128 caracteres');

export const registerSchema = profileSchema.extend({
  email: emailSchema,
  password: passwordSchema.min(8, 'A senha deve ter no mínimo 8 caracteres'),
});

// No login não se revela a política de senha: basta não ser vazia
export const loginSchema = z.object({
  email: emailSchema,
  password: passwordSchema.min(1, 'A senha é obrigatória'),
});

export const refreshTokenSchema = z.object({
  refreshToken: z
    .string({ error: 'O refresh token é obrigatório' })
    .min(1, 'O refresh token é obrigatório')
    .max(200, 'Refresh token inválido'),
});

export type RegisterRequestDTO = z.infer<typeof registerSchema>;
export type LoginRequestDTO = z.infer<typeof loginSchema>;
export type RefreshTokenRequestDTO = z.infer<typeof refreshTokenSchema>;
