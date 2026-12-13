import { collection, type Entity } from '../../shared/database';

interface Setting extends Entity {
  key: string;
  value?: string;
  revision?: number;
}

export const SystemSetting = collection<Setting>('SystemSetting', 'system_settings', {
  key: { type: String, unique: true },
  value: String,
  revision: Number,
});
