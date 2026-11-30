export const ROLES = ['TRAINER', 'GYM_LEADER', 'ADMIN'] as const;

export type Role = (typeof ROLES)[number];

// Papéis de liderança: podem alterar o papel de outros treinadores
export const STAFF_ROLES: readonly Role[] = ['GYM_LEADER', 'ADMIN'];

export function isStaff(role: Role): boolean {
  return STAFF_ROLES.includes(role);
}
