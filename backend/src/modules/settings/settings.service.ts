import { atomic } from '../../shared/database';
import { SystemSetting } from './settings.model';

const brandingKeys = ['workspaceName', 'contact'] as const;
export type WorkspaceBranding = Partial<Record<(typeof brandingKeys)[number], string>>;

export async function readWorkspaceBranding(): Promise<WorkspaceBranding> {
  const rows = await SystemSetting.find({ key: { $in: brandingKeys } }, 'key value').lean();
  const values = new Map(rows.map(({ key, value }) => [key, value?.trim()]));
  const branding: WorkspaceBranding = {};
  for (const key of brandingKeys) {
    const value = values.get(key);
    if (value) branding[key] = value;
  }
  return branding;
}

export async function updateWorkspaceBranding(branding: WorkspaceBranding) {
  await atomic(async (session) => {
    for (const key of brandingKeys) {
      const value = branding[key];
      if (value === undefined) continue;
      await SystemSetting.updateOne({ key }, { $set: { value } }, { upsert: true, session });
    }
  });
  return branding;
}
