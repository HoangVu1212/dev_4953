import { endpoint } from '../../routes/registry';
import { excelType } from '../../shared/excel';
import { upload } from '../../shared/files';
import * as controller from './user.controller';
import * as schema from './user.validation';

const tag = 'Users';
const options = { permission: 'MANAGE_USERS' } as const;
endpoint(
  'get',
  '/users',
  tag,
  'Danh sách tài khoản',
  { ...options, query: schema.listSchema },
  controller.list,
);
endpoint(
  'post',
  '/users',
  tag,
  'Cấp tài khoản',
  { ...options, body: schema.createSchema, status: 201 },
  controller.create,
);
endpoint(
  'post',
  '/users/invite-bulk',
  tag,
  'Mời nhân viên hàng loạt',
  { ...options, body: schema.batchSchema },
  controller.inviteBulk,
);
endpoint(
  'post',
  '/users/invite-bulk/preview',
  tag,
  'Đọc danh sách nhân viên từ Excel',
  { ...options, upload: true, middleware: [upload] },
  controller.previewExcel,
);
endpoint(
  'get',
  '/users/invite-bulk/template',
  tag,
  'Tải mẫu Excel mời nhân viên',
  { ...options, download: excelType },
  controller.excelTemplate,
);
endpoint('get', '/users/summary', tag, 'Tổng hợp trạng thái tài khoản', options, controller.summary);
endpoint('get', '/users/:id', tag, 'Chi tiết tài khoản', options, controller.detail);
endpoint(
  'patch',
  '/users/:id',
  tag,
  'Sửa tài khoản',
  { ...options, body: schema.editSchema },
  controller.edit,
);
endpoint('delete', '/users/:id', tag, 'Lưu trữ tài khoản', options, controller.archive);
endpoint(
  'patch',
  '/users/:id/role',
  tag,
  'Đổi vai trò',
  { ...options, body: schema.roleSchema },
  controller.changeRole,
);
endpoint(
  'patch',
  '/users/:id/status',
  tag,
  'Khóa hoặc mở tài khoản',
  { ...options, body: schema.statusSchema },
  controller.changeStatus,
);
endpoint(
  'post',
  '/users/:id/revoke-sessions',
  tag,
  'Thu hồi các phiên đăng nhập',
  options,
  controller.revokeSessions,
);
endpoint(
  'post',
  '/users/:id/resend-activation',
  tag,
  'Gửi lại liên kết kích hoạt',
  options,
  controller.resendActivation,
);
endpoint(
  'post',
  '/users/:id/reset-password',
  tag,
  'Gửi liên kết đặt lại mật khẩu',
  options,
  controller.resetPassword,
);
