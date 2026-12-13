import { z } from 'zod';
import { endpoint } from '../../routes/registry';
import { ok } from '../../shared/http';
import { short } from '../../shared/validation';
import { readWorkspaceBranding, updateWorkspaceBranding } from './settings.service';

const brandingSchema = z.object({ workspaceName: short.optional(), contact: short.optional() }).strict();
const admin = { permission: 'MANAGE_USERS' } as const;

endpoint(
  'get',
  '/system/branding',
  'Administration',
  'Thông tin đơn vị công khai',
  { public: true },
  async (_req, res) => ok(res, await readWorkspaceBranding()),
);
endpoint('get', '/system/settings', 'Administration', 'Thiết lập hệ thống', admin, async (_req, res) =>
  ok(res, await readWorkspaceBranding()),
);
endpoint(
  'patch',
  '/system/settings',
  'Administration',
  'Cập nhật thiết lập',
  { ...admin, body: brandingSchema },
  async (req, res) => ok(res, await updateWorkspaceBranding(brandingSchema.parse(req.body))),
);
