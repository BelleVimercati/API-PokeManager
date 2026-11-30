import cors from 'cors';
import { RequestHandler } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';

export interface SecurityConfig {
  isProduction: boolean;
  corsOrigins: string[];
  rateLimitWindowMinutes: number;
  rateLimitMax: number;
  authRateLimitMax: number;
  trustProxyHops: number;
}

// Cabeçalhos HTTP seguros e CORS restrito às origens configuradas
export function securityHeaders(config: SecurityConfig): RequestHandler[] {
  return [
    helmet({
      contentSecurityPolicy: {
        directives: {
          // Fora de produção a API roda em HTTP: não forçar HTTPS no Swagger
          upgradeInsecureRequests: config.isProduction ? [] : null,
        },
      },
    }),
    cors({ origin: config.corsOrigins }),
  ];
}

// Cada chamada cria um contador próprio, por IP, em memória
export function limiter(windowMinutes: number, max: number): RequestHandler {
  return rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit: max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      status: 'error',
      message: 'Muitas requisições. Tente novamente mais tarde.',
    },
  });
}
