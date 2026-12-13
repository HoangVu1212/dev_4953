import type { WorkspaceBranding } from '../modules/settings/settings.service';

const defaultWorkspace = 'Nakano Precision';
const defaultSender = `${defaultWorkspace} CNC`;
const defaultBranch = 'Chi nhánh Quảng Nam';

export const subjects = {
  account: `Tài khoản ${defaultSender} đã được cấp`,
  activation: `Kích hoạt tài khoản ${defaultSender}`,
  forgot: 'Yêu cầu đặt lại mật khẩu',
  password: 'Mật khẩu tài khoản đã được thay đổi',
  locked: 'Tài khoản của bạn đã bị khóa',
  checked: 'Phiếu tác nghiệp đã được kiểm tra',
  approved: 'Phiếu tác nghiệp đã được phê duyệt',
  revision: 'Phiếu tác nghiệp có Revision mới',
  low: 'Cảnh báo tồn kho dao thấp',
};
export type MailTemplate = keyof typeof subjects;
export type MailDetail = string | { temporaryPassword: string };

const content: Record<MailTemplate, { title: string; instruction?: string; button?: string; note?: string }> =
  {
    account: {
      title: 'Tài khoản của bạn đã sẵn sàng',
      instruction: 'Dùng thông tin dưới đây để đăng nhập vào hệ thống quản lý CNC.',
      button: 'Đăng nhập hệ thống',
      note: 'Bạn cần đổi mật khẩu ở lần đăng nhập đầu tiên.',
    },
    activation: {
      title: 'Kích hoạt tài khoản của bạn',
      instruction: 'Chọn nút bên dưới để thiết lập mật khẩu và bắt đầu sử dụng hệ thống CNC.',
      button: 'Kích hoạt tài khoản',
      note: 'Liên kết có hiệu lực trong 24 giờ.',
    },
    forgot: {
      title: 'Đặt lại mật khẩu',
      instruction: 'Sử dụng liên kết bên dưới để chọn mật khẩu mới cho tài khoản của bạn.',
      button: 'Đặt lại mật khẩu',
      note: 'Liên kết có hiệu lực trong 30 phút. Bạn có thể bỏ qua thư nếu không yêu cầu đặt lại mật khẩu.',
    },
    password: {
      title: 'Mật khẩu đã được thay đổi',
      instruction: 'Nếu bạn không thực hiện thay đổi này, vui lòng liên hệ quản trị viên hệ thống.',
    },
    locked: {
      title: 'Tài khoản đã bị khóa',
      instruction: 'Liên hệ quản trị viên hệ thống để được hỗ trợ mở khóa quyền truy cập.',
    },
    checked: { title: 'Đã kiểm tra phiếu tác nghiệp' },
    approved: { title: 'Đã phê duyệt phiếu tác nghiệp' },
    revision: { title: 'Có phiên bản phiếu tác nghiệp mới' },
    low: { title: 'Cảnh báo tồn kho dao thấp' },
  };

const escapeHtml = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

function actionUrl(value: string, origin: string) {
  try {
    const target = new URL(value);
    if (['http:', 'https:'].includes(target.protocol) && target.origin === origin) return target.href;
  } catch {
    // The text fallback remains available when the message has no usable link.
  }
}

const paragraph = 'margin:0 0 18px;color:#45546d;font-size:16px;line-height:1.6';
const detailBox =
  'margin:0 0 24px;padding:18px 20px;background:#f4f5ff;border:1px solid #e3e5f8;border-radius:12px';
const dataLabel = 'margin:0 0 4px;color:#535580;font-size:13px;line-height:1.4;font-weight:bold';

export function renderMail(
  template: MailTemplate,
  recipient: string,
  origin: string,
  detail?: MailDetail,
  branding: WorkspaceBranding = {},
) {
  const { title, instruction, button, note } = content[template];
  const workspaceName = branding.workspaceName?.replace(/\s+/g, ' ').trim();
  const senderName = workspaceName || defaultSender;
  const headerName = workspaceName || defaultWorkspace;
  const headerDetails = workspaceName ? 'Hệ thống CNC' : `Hệ thống CNC · ${defaultBranch}`;
  const signature = workspaceName || `${defaultWorkspace} · ${defaultBranch}`;
  const contact = branding.contact?.trim();
  const linked = template === 'activation' || template === 'forgot';
  const detailText = typeof detail === 'string' ? detail : undefined;
  const credentials = template === 'account' && typeof detail === 'object' ? detail : undefined;
  const href = credentials
    ? actionUrl(origin + '/login', origin)
    : linked && detailText
      ? actionUrl(detailText, origin)
      : undefined;
  const message = linked ? undefined : detailText;
  const fields = credentials
    ? ([
        ['Email đăng nhập', recipient],
        ['Mật khẩu tạm thời', credentials.temporaryPassword],
      ] as const)
    : [];
  const fieldHtml = fields
    .map(
      ([label, value], index) =>
        `<p style="${dataLabel}">${label}</p><p style="margin:0 0 ${index === fields.length - 1 ? 0 : 16}px;color:#242943;font-size:16px;font-weight:bold;overflow-wrap:anywhere;${index === 1 ? 'font-family:Consolas,monospace;word-break:break-all' : ''}">${escapeHtml(value)}</p>`,
    )
    .join('');

  return {
    senderName,
    subject: subjects[template].replace(defaultSender, () => senderName),
    text: [
      title,
      instruction,
      ...fields.map(([label, value]) => `${label}\n${value}`),
      message,
      href && `${button}\n${href}`,
      note,
      signature,
      contact && `Liên hệ hỗ trợ: ${contact}`,
    ]
      .filter(Boolean)
      .join('\n\n'),
    html: `<!doctype html>
<html lang="vi">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title></head>
<body style="margin:0;padding:0;background:#eef1f8;color:#182337;font-family:Arial,sans-serif">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f8">
    <tr><td align="center" style="padding:24px 12px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:576px;background:#ffffff;border:1px solid #dfe5f1;border-radius:16px">
        <tr><td bgcolor="#202344" style="padding:23px 25px;border-radius:15px 15px 0 0;border-top:4px solid #8f85f9">
          <p style="margin:0 0 4px;color:#fff;font-size:20px;line-height:1.3;font-weight:bold;overflow-wrap:anywhere">${escapeHtml(headerName)}</p>
          <p style="margin:0;color:#c9ccee;font-size:13px;line-height:1.4">${headerDetails}</p>
        </td></tr>
        <tr><td style="padding:28px 25px">
          <h1 style="margin:0 0 14px;color:#202344;font-size:26px;line-height:1.2">${title}</h1>
          ${instruction ? `<p style="${paragraph}">${instruction}</p>` : ''}
          ${fieldHtml ? `<div style="${detailBox}">${fieldHtml}</div>` : ''}
          ${message ? `<p style="${paragraph}">${escapeHtml(message).replace(/\r?\n/g, '<br>')}</p>` : ''}
          ${href ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px"><tr><td bgcolor="#4544a8" style="border-radius:9px"><a href="${escapeHtml(href)}" style="display:inline-block;padding:13px 20px;border:1px solid #4544a8;border-radius:9px;color:#ffffff;font-size:15px;line-height:1.35;font-weight:bold;text-decoration:none">${button}</a></td></tr></table>` : ''}
          ${note ? `<p style="margin:0;color:#596783;font-size:14px;line-height:1.5">${note}</p>` : ''}
        </td></tr>
        <tr><td style="padding:16px 25px;border-top:1px solid #e6eaf4;border-radius:0 0 15px 15px;background:#f8f9fd;color:#596783;font-size:13px;line-height:1.5">
          <p style="margin:0;overflow-wrap:anywhere">${escapeHtml(signature)}</p>
          ${contact ? `<p style="margin:6px 0 0;overflow-wrap:anywhere"><strong>Liên hệ hỗ trợ:</strong> ${escapeHtml(contact).replace(/\r\n?|\n/g, '<br>')}</p>` : ''}
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`,
  };
}
