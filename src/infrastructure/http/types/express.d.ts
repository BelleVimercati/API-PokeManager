import { Role } from '@domain/entities/Role';

declare global {
  namespace Express {
    interface Request {
      // Preenchido pelo middleware authenticate
      auth?: { id: number; role: Role };
    }
  }
}
