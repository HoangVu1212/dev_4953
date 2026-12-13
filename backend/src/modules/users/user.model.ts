import { roles, statuses, type Role } from '../../constants/permissions';
import { collection, softDelete, type Entity } from '../../shared/database';
export interface UserRecord extends Entity {
  employeeCode: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  status: (typeof statuses)[number];
  phone?: string;
  department?: string;
  notes?: string;
  mustChangePassword: boolean;
  failures: number;
  lockedUntil?: Date;
  sessionVersion: number;
}
export const User = collection<UserRecord>(
  'User',
  'users',
  {
    employeeCode: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: roles, required: true },
    status: { type: String, enum: statuses, required: true },
    phone: String,
    department: String,
    notes: String,
    mustChangePassword: { type: Boolean, default: false },
    ...softDelete,
    failures: { type: Number, default: 0, select: false },
    lockedUntil: { type: Date, select: false },
    sessionVersion: { type: Number, default: 0, select: false },
  },
  [[{ role: 1, status: 1, deletedAt: 1 }]],
);
