import * as argon2 from 'argon2';
import { IPasswordHasher } from '@domain/gateways/IPasswordHasher';

export class Argon2PasswordHasher implements IPasswordHasher {
  hash(password: string): Promise<string> {
    // argon2id é a variante recomendada pela OWASP; o salt é gerado sozinho
    return argon2.hash(password, { type: argon2.argon2id });
  }

  verify(hash: string, password: string): Promise<boolean> {
    return argon2.verify(hash, password);
  }
}
