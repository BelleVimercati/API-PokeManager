import { isStaff, Role } from '@domain/entities/Role';
import { Trainer } from '@domain/entities/Trainer';

export interface TrainerResponseDTO {
  id: number;
  name: string;
  specialty: string | null;
  role: Role;
  email?: string | null;
}

// Única porta de saída de um treinador para o JSON. Os campos são listados um
// a um: um campo novo na entidade (como passwordHash) não vaza por acidente.
// O e-mail só aparece para o próprio dono ou para a liderança.
export function toTrainerResponse(
  trainer: Trainer,
  viewer: { id: number; role: Role },
): TrainerResponseDTO {
  const canSeeEmail = viewer.id === trainer.id || isStaff(viewer.role);

  return {
    id: trainer.id!,
    name: trainer.name,
    specialty: trainer.specialty,
    role: trainer.role,
    ...(canSeeEmail && { email: trainer.email }),
  };
}
