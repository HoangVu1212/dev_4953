export type Role = 'ADMIN' | 'ENGINEER' | 'TOOL_CRIB' | 'OPERATOR';
export type Permission =
  'EDIT_TOOLS' | 'DELETE_TOOLS' | 'MANAGE_STOCK' | 'EDIT_PROCESS' | 'APPROVE_PROCESS' | 'MANAGE_USERS';
export interface User {
  _id: string;
  name: string;
  email: string;
  employeeCode: string;
  role: Role;
  status: string;
  permissions: Permission[];
  mustChangePassword: boolean;
  phone?: string;
  department?: string;
  notes?: string;
}
export type Session = { accessToken: string; user: User };
