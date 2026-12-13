import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import nodemailer from 'nodemailer';
import { env } from './env';
import { readWorkspaceBranding } from '../modules/settings/settings.service';
import { collection, repository, search, type Entity, type Page } from '../shared/database';
import { conflict, missing } from '../shared/errors';
import { renderMail, type MailDetail, type MailTemplate } from './mail-template';
type Outcome = 'SENT' | 'FAILED' | 'UNCONFIGURED';
interface DeliveryRecord extends Entity {
  recipient: string;
  template: MailTemplate;
  outcome: Outcome;
  retryable: boolean;
  attempts: number;
  lastAttempt: Date;
  retryUntil: Date;
  lockedUntil?: Date | null;
  payload?: string;
}
const Delivery = collection<DeliveryRecord>(
  'MailDelivery',
  'mail_deliveries',
  {
    recipient: String,
    template: String,
    outcome: String,
    retryable: Boolean,
    attempts: Number,
    lastAttempt: Date,
    retryUntil: { type: Date, expires: 0 },
    lockedUntil: Date,
    payload: { type: String, select: false },
  },
  [[{ createdAt: -1 }], [{ outcome: 1, createdAt: -1 }]],
);
const repo = repository(Delivery);
const transport =
  env.EMAIL_USER && env.EMAIL_PASS && !env.EMAIL_PASS.startsWith('<') && env.NODE_ENV !== 'test'
    ? nodemailer.createTransport({
        host: env.EMAIL_HOST,
        port: env.EMAIL_PORT,
        secure: env.EMAIL_SECURE,
        requireTLS: !env.EMAIL_SECURE,
        auth: { user: env.EMAIL_USER, pass: env.EMAIL_PASS.replace(/\s/g, '') },
        connectionTimeout: 5000,
        socketTimeout: 8000,
      })
    : undefined;
const key = createHmac('sha256', env.JWT_REFRESH_SECRET).update('nakano-cnc-mail-delivery-v1').digest();
function encrypt(detail: string) {
  const nonce = randomBytes(12),
    cipher = createCipheriv('aes-256-gcm', key, nonce);
  const encrypted = Buffer.concat([cipher.update(detail, 'utf8'), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), encrypted]).toString('base64');
}
function decrypt(value: string | undefined) {
  if (!value) return undefined;
  const payload = Buffer.from(value, 'base64'),
    cipher = createDecipheriv('aes-256-gcm', key, payload.subarray(0, 12));
  cipher.setAuthTag(payload.subarray(12, 28));
  return Buffer.concat([cipher.update(payload.subarray(28)), cipher.final()]).toString('utf8');
}
async function send(recipient: string, template: MailTemplate, detail?: MailDetail): Promise<Outcome> {
  if (!transport) return 'UNCONFIGURED';
  try {
    const branding = await readWorkspaceBranding().catch(() => {
      console.error('Could not load email branding settings');
      return {};
    });
    const { senderName, ...message } = renderMail(template, recipient, env.CLIENT_URL, detail, branding);
    await transport.sendMail({
      from: { name: senderName, address: env.EMAIL_USER! },
      to: recipient,
      ...message,
    });
    return 'SENT';
  } catch {
    return 'FAILED';
  }
}
export async function deliver(recipient: string, template: MailTemplate, detail?: MailDetail) {
  const outcome = await send(recipient, template, detail);
  // Messages containing passwords or one-time links must not enter the retry queue.
  const retryable = template !== 'account' && template !== 'activation' && template !== 'forgot';
  try {
    await Delivery.create({
      recipient,
      template,
      outcome,
      retryable,
      attempts: 1,
      lastAttempt: new Date(),
      retryUntil: new Date(Date.now() + 30 * 86_400_000),
      ...(retryable &&
        outcome !== 'SENT' &&
        typeof detail === 'string' &&
        detail && { payload: encrypt(detail) }),
    });
  } catch {
    console.error('Could not record email delivery');
  }
  return outcome;
}
export const listMail = (query: Page & { outcome?: Outcome }) =>
  repo.list(
    {
      ...search(['recipient', 'template'], query.q),
      ...(query.outcome && { outcome: query.outcome }),
    },
    query,
    ['recipient', 'template', 'outcome', 'updatedAt'],
  );
export async function retryMail(id: string) {
  const now = new Date();
  const row = await Delivery.findOneAndUpdate(
    {
      _id: id,
      outcome: { $in: ['FAILED', 'UNCONFIGURED'] },
      retryable: true,
      attempts: { $lt: 8 },
      retryUntil: { $gt: now },
      $or: [{ lockedUntil: null }, { lockedUntil: { $lt: now } }],
    },
    { $set: { lockedUntil: new Date(now.getTime() + 60_000), lastAttempt: now }, $inc: { attempts: 1 } },
    { new: true },
  )
    .select('+payload')
    .lean();
  if (!row) {
    if (!(await Delivery.exists({ _id: id }))) throw missing('Lượt gửi email');
    throw conflict('Lượt gửi này đã thành công, hết hạn hoặc cần tạo liên kết mới từ trang tài khoản');
  }
  let outcome: Outcome = 'FAILED';
  try {
    outcome = await send(row.recipient, row.template, decrypt(row.payload));
  } catch {
    /* key may have been rotated */
  }
  await Delivery.updateOne(
    { _id: id, lastAttempt: now },
    { $set: { outcome, lockedUntil: null }, ...(outcome === 'SENT' && { $unset: { payload: 1 } }) },
  );
  return { emailDelivery: outcome };
}
