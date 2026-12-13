import { rateLimit } from 'express-rate-limit';
import { endpoint } from '../../routes/registry';
import * as controller from './auth.controller';
import { credentials, passwordChange, passwordLink, profileUpdate, resetAddress } from './auth.validation';

const tag = 'Authentication';
const limited = rateLimit({
  windowMs: 900000,
  limit: 40,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_req, res) =>
    res
      .status(429)
      .json({ success: false, message: 'Vui lòng thử lại sau', errorCode: 'RATE_LIMIT', errors: [] }),
});

endpoint(
  'post',
  '/auth/login',
  tag,
  'Đăng nhập',
  { public: true, cookie: true, body: credentials, middleware: [limited] },
  controller.login,
);
endpoint(
  'post',
  '/auth/refresh',
  tag,
  'Xoay vòng Refresh Token',
  { public: true, cookie: true },
  controller.refresh,
);
endpoint('post', '/auth/logout', tag, 'Đăng xuất', { public: true, cookie: true }, controller.logout);
endpoint('get', '/auth/me', tag, 'Hồ sơ cá nhân', { allowTemporary: true }, controller.me);
endpoint('patch', '/auth/me', tag, 'Cập nhật hồ sơ', { body: profileUpdate }, controller.updateMe);
endpoint(
  'post',
  '/auth/change-password',
  tag,
  'Đổi mật khẩu',
  { allowTemporary: true, body: passwordChange, middleware: [limited] },
  controller.changePassword,
);
endpoint(
  'post',
  '/auth/forgot-password',
  tag,
  'Yêu cầu email đặt lại mật khẩu',
  { public: true, body: resetAddress, middleware: [limited] },
  controller.forgot,
);

for (const [route, kind] of [
  ['activate', 'activation'],
  ['reset-password', 'reset'],
] as const) {
  endpoint(
    'post',
    '/auth/' + route,
    tag,
    'Thiết lập mật khẩu qua liên kết',
    { public: true, body: passwordLink, middleware: [limited] },
    controller.consume(kind),
  );
}
