import { Role } from './Role';

export interface TrainerProps {
  id?: number;
  name: string;
  email: string | null;
  specialty: string | null;
  passwordHash?: string | null;
  role?: Role;
}

export class Trainer {
  private readonly props: TrainerProps;

  constructor(props: TrainerProps) {
    this.props = props;
  }

  public get id(): number | undefined {
    return this.props.id;
  }

  public get name(): string {
    return this.props.name;
  }

  public get email(): string | null {
    return this.props.email;
  }

  public get specialty(): string | null {
    return this.props.specialty;
  }

  // Dado sensível: nunca deve ir para uma resposta HTTP
  public get passwordHash(): string | null {
    return this.props.passwordHash ?? null;
  }

  public get role(): Role {
    return this.props.role ?? 'TRAINER';
  }
}
