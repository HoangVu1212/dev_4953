import { z } from 'zod';
import { listMail, retryMail } from '../../config/mail';
import { endpoint } from '../../routes/registry';
import { ok, page, paramId } from '../../shared/http';
import { pagination } from '../../shared/validation';
const options = { permission: 'MANAGE_USERS' } as const;
const query = pagination.extend({ outcome: z.enum(['SENT', 'FAILED', 'UNCONFIGURED']).optional() });
endpoint(
  'get',
  '/system/mail',
  'Administration',
  'Trạng thái gửi email',
  { ...options, query },
  async (req, res) => page(res, await listMail(query.parse(req.query))),
);
endpoint(
  'post',
  '/system/mail/:id/retry',
  'Administration',
  'Gửi lại thông báo email',
  options,
  async (req, res) => ok(res, await retryMail(paramId(req))),
);
