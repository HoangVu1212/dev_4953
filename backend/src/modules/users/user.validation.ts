import { z } from 'zod';
import { roles, statuses } from '../../constants/permissions';
import { email, label, note, pagination, password, short } from '../../shared/validation';

const employeeRoles = ['ENGINEER', 'TOOL_CRIB', 'OPERATOR'] as const;
const userRoles = z.enum(roles);
const userStatus = z.enum(statuses);
const fields = z.object({
  name: label,
  phone: short.optional(),
  department: short.optional(),
  notes: note.optional(),
  email,
  employeeCode: label.transform((v) => v.toUpperCase()),
});
const employee = fields.extend({ role: z.enum(employeeRoles) }).strict();

export const listSchema = pagination.extend({ role: userRoles.optional(), status: userStatus.optional() });
export const editSchema = fields.partial().strict();
export const roleSchema = z.object({ role: userRoles }).strict();
export const statusSchema = z.object({ status: userStatus }).strict();
export const createSchema = employee.extend({
  mode: z.enum(['activation', 'temporary']),
  temporaryPassword: password.or(z.literal('').transform(() => undefined)).optional(),
});

export const batchLimit = 30;
export const inviteRow = employee.omit({ notes: true });
export const batchSchema = z
  .object({
    employees: z.array(z.record(z.unknown())).min(1).max(batchLimit),
  })
  .strict();
export type NewEmployee = z.infer<typeof employee>;
