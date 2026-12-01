import { Trainer } from '@domain/entities/Trainer';
import { Role } from '@domain/entities/Role';

export interface IPgTrainerRepository {
  create(trainer: Trainer): Promise<Trainer>;
  // Atualiza só os dados de perfil (nome, e-mail e especialidade)
  update(trainer: Trainer): Promise<void>;
  updateRole(id: number, role: Role): Promise<void>;
  findById(id: number): Promise<Trainer | null>;
  findByEmail(email: string): Promise<Trainer | null>;
  findAll(): Promise<Trainer[]>;
}
