export const roles = ['ADMIN', 'ENGINEER', 'TOOL_CRIB', 'OPERATOR'] as const;
export type Role = (typeof roles)[number];
export const statuses = ['PENDING_ACTIVATION', 'ACTIVE', 'LOCKED', 'DISABLED'] as const;
export const isoGroups = ['P', 'M', 'K', 'N', 'S', 'H'] as const;
export type Permission =
  'EDIT_TOOLS' | 'DELETE_TOOLS' | 'MANAGE_STOCK' | 'EDIT_PROCESS' | 'APPROVE_PROCESS' | 'MANAGE_USERS';
const grants: Record<Role, Permission[]> = {
  ADMIN: ['EDIT_TOOLS', 'DELETE_TOOLS', 'MANAGE_STOCK', 'EDIT_PROCESS', 'APPROVE_PROCESS', 'MANAGE_USERS'],
  ENGINEER: ['EDIT_TOOLS', 'EDIT_PROCESS', 'APPROVE_PROCESS'],
  TOOL_CRIB: ['MANAGE_STOCK'],
  OPERATOR: [],
};
export const permissions = (role: Role) => [...grants[role]];
export const can = (role: Role, permission: Permission) => grants[role].includes(permission);
export const technical = (role: Role) => can(role, 'EDIT_PROCESS');
