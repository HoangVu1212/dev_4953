import { collection, ref, type Entity } from '../../shared/database';
interface Expiring extends Entity {
  user: string;
  digest: string;
  expiresAt: Date;
  version: number;
  usedAt?: Date;
}
interface Session extends Expiring {
  revokedAt?: Date;
}
const fields = {
  user: ref('User'),
  digest: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true, expires: 0 },
  version: Number,
  usedAt: Date,
};
export const Refresh = collection<Session>('Refresh', 'refresh_tokens', { ...fields, revokedAt: Date }, [
  [{ user: 1, revokedAt: 1 }],
]);
export const Reset = collection<Expiring>('Reset', 'password_reset_tokens', fields, [
  [{ user: 1, usedAt: 1 }],
]);
export const Activation = collection<Expiring>('Activation', 'account_activation_tokens', fields, [
  [{ user: 1, usedAt: 1 }],
]);
