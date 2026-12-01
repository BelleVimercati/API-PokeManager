import { randomUUID } from 'node:crypto';
import { Trainer } from '@domain/entities/Trainer';
import { UnauthorizedError } from '@domain/errors/unauthorized-error';
import { IPasswordHasher } from '@domain/gateways/IPasswordHasher';
import { IPgTrainerRepository } from '@domain/repositories/IPgTrainerRepository';
import { SessionIssuer, SessionTokens } from './SessionIssuer';

interface LoginDTO {
  email: string;
  password: string;
}

// Mesma mensagem para qualquer falha: não revela quais e-mails existem
const INVALID_CREDENTIALS_MESSAGE = 'E-mail ou senha inválidos';

export class LoginUseCase {
  private dummyHash?: Promise<string>;

  constructor(
    private readonly trainerRepository: IPgTrainerRepository,
    private readonly passwordHasher: IPasswordHasher,
    private readonly sessionIssuer: SessionIssuer,
  ) {}

  async execute({
    email,
    password,
  }: LoginDTO): Promise<SessionTokens & { trainer: Trainer }> {
    const trainer = await this.trainerRepository.findByEmail(email);

    // Sem treinador (ou sem senha), compara com um hash descartável para o
    // tempo de resposta ser parecido com o de uma senha errada
    this.dummyHash ??= this.passwordHasher.hash(randomUUID());
    const hash = trainer?.passwordHash ?? (await this.dummyHash);
    const passwordMatches = await this.passwordHasher.verify(hash, password);

    if (!trainer?.passwordHash || !passwordMatches) {
      throw new UnauthorizedError(INVALID_CREDENTIALS_MESSAGE);
    }

    const tokens = await this.sessionIssuer.issue(trainer.id!);
    return { ...tokens, trainer };
  }
}
