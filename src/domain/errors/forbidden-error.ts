import { AppError } from './app.error';

export class ForbiddenError extends AppError {
  constructor(message = 'Você não tem permissão para esta ação') {
    super(message, 403);
  }
}
