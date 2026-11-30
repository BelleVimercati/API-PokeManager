import { z } from 'zod';

// Valor de exemplo do .env.example: aceito só fora de produção
export const EXAMPLE_JWT_SECRET =
  'troque-este-segredo-de-desenvolvimento-0123456789';

const positiveInt = (defaultValue: number) =>
  z.coerce.number().int().positive().default(defaultValue);

export const envSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
    PORT: positiveInt(3333).pipe(z.number().max(65535)),
    DATABASE_URL: z.url({
      protocol: /^postgres(ql)?$/,
      error: 'DATABASE_URL deve ser uma URL do PostgreSQL',
    }),

    // Autenticação
    JWT_SECRET: z
      .string({ error: 'JWT_SECRET é obrigatório' })
      .min(32, 'JWT_SECRET deve ter no mínimo 32 caracteres'),
    ACCESS_TOKEN_TTL_SECONDS: positiveInt(900),
    REFRESH_TOKEN_TTL_DAYS: positiveInt(7),

    // Origens liberadas no CORS, separadas por vírgula
    CORS_ORIGINS: z
      .string()
      .default('http://localhost:3000')
      .transform((value) =>
        value
          .split(',')
          .map((origin) => origin.trim().replace(/\/+$/, ''))
          .filter(Boolean),
      )
      .pipe(z.array(z.url('CORS_ORIGINS deve conter apenas URLs'))),

    // Rate limit
    RATE_LIMIT_WINDOW_MINUTES: positiveInt(15),
    RATE_LIMIT_MAX: positiveInt(100),
    AUTH_RATE_LIMIT_MAX: positiveInt(10),
    // Número de proxies reversos na frente da API (0 = nenhum)
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),

    // Variáveis de ambiente são sempre string
    USE_EXTERNAL_API: z
      .enum(['true', 'false'])
      .default('true')
      .transform((value) => value === 'true'),
  })
  .refine(
    (env) =>
      env.NODE_ENV !== 'production' || env.JWT_SECRET !== EXAMPLE_JWT_SECRET,
    {
      path: ['JWT_SECRET'],
      error: 'Em produção, JWT_SECRET não pode ser o valor de exemplo',
    },
  );

export type Env = z.infer<typeof envSchema>;
