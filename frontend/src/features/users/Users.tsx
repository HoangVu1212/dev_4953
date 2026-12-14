import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Archive,
  ArrowLeft,
  BadgeCheck,
  Building2,
  ContactRound,
  KeyRound,
  LockKeyhole,
  LockKeyholeOpen,
  Mail,
  MailCheck,
  Pencil,
  Phone,
  ShieldOff,
  ShieldCheck,
  UserPlus,
  UsersRound,
} from 'lucide-react';
import { useUser } from '../../app/store';
import { useCommandMutation, useReadQuery, type Command, type Row } from '../../shared/api/api';
import { Form, type Field } from '../../shared/form';
import {
  Action,
  ErrorState,
  ListTable,
  Loading,
  Modal,
  Panel,
  RouteButton,
  Status,
  labels,
  options,
  text,
} from '../../shared/ui';
import { AccountHeader } from './AccountHeader';
import { employeeRoles, useUserSummaryQuery } from './users.api';
import styles from './Users.module.css';

const roles = ['ADMIN', ...employeeRoles];
const statuses = ['PENDING_ACTIVATION', 'ACTIVE', 'LOCKED', 'DISABLED'];
const contactFields: Field[] = [
  { key: 'employeeCode', label: 'Mã nhân viên', required: true },
  { key: 'name', label: 'Họ và tên', required: true },
  { key: 'email', label: 'Email', type: 'email', required: true },
  { key: 'phone', label: 'Số điện thoại' },
  { key: 'department', label: 'Bộ phận' },
];
const notesField: Field = { key: 'notes', label: 'Ghi chú', type: 'textarea' };
const profileFields = [
  { key: 'employeeCode', label: 'Mã nhân viên', icon: ContactRound },
  { key: 'department', label: 'Bộ phận', icon: Building2 },
  { key: 'email', label: 'Email', icon: Mail },
  { key: 'phone', label: 'Số điện thoại', icon: Phone },
] as const;
type QuickAction = 'lock' | 'unlock' | 'enable' | 'archive' | 'resend';
const actions = {
  lock: { label: 'Khóa tài khoản', done: 'Đã khóa tài khoản.', icon: LockKeyhole },
  unlock: { label: 'Mở khóa tài khoản', done: 'Đã mở khóa tài khoản.', icon: LockKeyholeOpen },
  enable: { label: 'Kích hoạt lại tài khoản', done: 'Đã kích hoạt lại tài khoản.', icon: BadgeCheck },
  archive: {
    label: 'Lưu trữ tài khoản',
    done: 'Đã chuyển tài khoản sang trạng thái Vô hiệu hóa.',
    icon: Archive,
  },
  resend: { label: 'Gửi lại liên kết kích hoạt', done: 'Đã gửi liên kết kích hoạt.', icon: Mail },
};

const summaryCards = [
  { key: 'total', label: 'Tổng tài khoản', icon: UsersRound, tone: 'teal' },
  { key: 'ACTIVE', label: 'Đang hoạt động', icon: BadgeCheck, tone: 'green' },
  { key: 'PENDING_ACTIVATION', label: 'Chờ kích hoạt', icon: Mail, tone: 'amber' },
  { key: 'LOCKED', label: 'Đã khóa', icon: LockKeyhole, tone: 'rose' },
  { key: 'DISABLED', label: 'Vô hiệu hóa', icon: Archive, tone: 'slate' },
];

function AccountSummary() {
  const { data } = useUserSummaryQuery();
  const summary = data?.data;
  return (
    <dl className={styles.metrics} aria-label="Tình trạng tài khoản">
      {summaryCards.map(({ key, label, icon: Icon, tone }) => (
        <div key={key} className={styles.metric} data-tone={tone}>
          <dt>
            <Icon size={20} aria-hidden="true" />
            {label}
          </dt>
          <dd>{summary ? (key === 'total' ? summary.total : (summary.byStatus[key] ?? 0)) : '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Users() {
  const self = useUser();
  const [selected, setSelected] = useState<{ user: Row; action: QuickAction }>();
  const [feedback, setFeedback] = useState<{ message: string; success: boolean }>();
  const [run, state] = useCommandMutation();

  function open(user: Row, action: QuickAction) {
    state.reset();
    setSelected({ user, action });
  }

  async function execute() {
    if (!selected || state.isLoading) return;
    const { action, user } = selected;
    const base = '/users/' + user._id;
    const command =
      action === 'archive'
        ? { url: base, method: 'DELETE' as const }
        : action === 'resend'
          ? { url: base + '/resend-activation', method: 'POST' as const }
          : {
              url: base + '/status',
              method: 'PATCH' as const,
              body: { status: action === 'lock' ? 'LOCKED' : 'ACTIVE' },
            };
    const result = await run({ ...command, invalidate: ['Users'] });
    if (!result.data) return;
    const success = action !== 'resend' || (result.data.data as Row).emailDelivery === 'SENT';
    setFeedback({
      success,
      message: success ? actions[action].done : 'Chưa gửi được email kích hoạt. Có thể gửi lại từ danh sách.',
    });
    setSelected(undefined);
  }

  return (
    <>
      <AccountHeader
        icon={UsersRound}
        title="Quản lý tài khoản"
        description="Mời nhân viên, phân quyền và quản lý quyền truy cập hệ thống."
        actions={
          <>
            <RouteButton to="/users/invite-bulk">
              <UsersRound size={17} /> Mời hàng loạt
            </RouteButton>
            <RouteButton to="/users/create" primary>
              <UserPlus size={17} /> Mời nhân viên
            </RouteButton>
          </>
        }
      />
      <AccountSummary />
      {feedback && (
        <div className={'feedback ' + (feedback.success ? 'success' : 'failure')} role="status">
          {feedback.message}
        </div>
      )}
      <ListTable
        url="/users"
        tag="Users"
        title={
          <>
            <ContactRound size={18} aria-hidden="true" /> Danh sách nhân viên
          </>
        }
        searchPlaceholder="Tìm theo tên, email hoặc mã nhân viên…"
        empty="Chưa tìm thấy tài khoản phù hợp"
        filters={[
          { key: 'role', label: 'Vai trò', options: options(roles) },
          { key: 'status', label: 'Trạng thái', options: options(statuses) },
        ]}
        columns={[
          {
            key: 'name',
            title: 'Nhân viên',
            sortable: true,
            cell: (r) => (
              <div className={styles.identity}>
                <span className={styles.initial} aria-hidden="true">
                  {text(r.name).slice(0, 1).toUpperCase()}
                </span>
                <div>
                  <Link to={'/users/' + r._id}>{text(r.name)}</Link>
                  <span className={styles.email}>{text(r.email)}</span>
                </div>
              </div>
            ),
          },
          { key: 'employeeCode', title: 'Mã nhân viên', sortable: true },
          { key: 'department', title: 'Bộ phận' },
          {
            key: 'role',
            title: 'Vai trò',
            sortable: true,
            cell: (r) => (
              <span className={styles.role} data-role={r.role}>
                {labels[text(r.role)] ?? text(r.role)}
              </span>
            ),
          },
          { key: 'status', title: 'Trạng thái', sortable: true, cell: (r) => <Status value={r.status} /> },
          {
            key: 'action',
            title: 'Thao tác',
            cell: (r) => (
              <div className={styles.rowActions}>
                <Link
                  className="button"
                  to={'/users/' + r._id + '/edit'}
                  aria-label={`Sửa tài khoản ${text(r.name)}`}
                  title="Sửa tài khoản"
                >
                  <Pencil size={15} />
                </Link>
                {r.status === 'PENDING_ACTIVATION' && (
                  <AccountAction user={r} action="resend" onOpen={open} />
                )}
                {r._id !== self?._id && (
                  <>
                    {r.status !== 'PENDING_ACTIVATION' && (
                      <AccountAction
                        user={r}
                        action={
                          r.status === 'ACTIVE' ? 'lock' : r.status === 'DISABLED' ? 'enable' : 'unlock'
                        }
                        onOpen={open}
                      />
                    )}
                    {r.status !== 'DISABLED' && <AccountAction user={r} action="archive" onOpen={open} />}
                  </>
                )}
              </div>
            ),
          },
        ]}
      />
      {selected && (
        <Modal
          title={actions[selected.action].label}
          onClose={() => !state.isLoading && setSelected(undefined)}
        >
          <p>
            <strong>{text(selected.user.name)}</strong> · {text(selected.user.email)}
          </p>
          {(selected.action === 'lock' || selected.action === 'archive') && (
            <p>Tài khoản sẽ mất quyền truy cập và các phiên đăng nhập đang hoạt động sẽ kết thúc.</p>
          )}
          {selected.action === 'archive' && (
            <p>Tài khoản sẽ hiển thị trong danh sách với trạng thái Vô hiệu hóa.</p>
          )}
          {state.error && <ErrorState error={state.error} />}
          <div className="actions">
            <button type="button" disabled={state.isLoading} onClick={() => setSelected(undefined)}>
              Hủy
            </button>
            <button
              type="button"
              className={selected.action === 'archive' ? 'danger' : 'primary'}
              disabled={state.isLoading}
              onClick={() => void execute()}
            >
              {state.isLoading ? 'Đang xử lý…' : actions[selected.action].label}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

function AccountAction({
  user,
  action,
  onOpen,
}: {
  user: Row;
  action: QuickAction;
  onOpen: (user: Row, action: QuickAction) => void;
}) {
  const { icon: Icon, label } = actions[action];
  return (
    <button
      type="button"
      className={action === 'archive' ? 'danger' : undefined}
      aria-label={`${label} ${text(user.name)}`}
      title={label}
      onClick={() => onOpen(user, action)}
    >
      <Icon size={15} />
    </button>
  );
}

const issueModes = [
  {
    value: 'activation',
    icon: MailCheck,
    label: 'Liên kết kích hoạt',
    description: 'Nhân viên tự đặt mật khẩu qua liên kết gửi đến email.',
  },
  {
    value: 'temporary',
    icon: KeyRound,
    label: 'Mật khẩu tạm',
    description: 'Gửi mật khẩu qua email và yêu cầu đổi khi đăng nhập lần đầu.',
  },
] as const;
type IssueMode = (typeof issueModes)[number]['value'];

export function UserForm() {
  const { id } = useParams(),
    navigate = useNavigate();
  const [mode, setMode] = useState<IssueMode>('activation');
  const req = useReadQuery({ url: '/users/' + id, tag: 'Users' }, { skip: !id });
  const [save, state] = useCommandMutation();
  if (req.error) return <ErrorState error={req.error} />;
  if (req.isLoading) return <Loading />;
  const extended: Field[] = id
    ? [...contactFields, notesField]
    : [
        ...contactFields,
        { key: 'role', label: 'Vai trò', required: true, options: options(employeeRoles) },
        ...(mode === 'temporary'
          ? [
              {
                key: 'temporaryPassword',
                label: 'Mật khẩu tạm (tùy chọn)',
                type: 'password' as const,
                min: 10,
                max: 72,
              },
            ]
          : []),
        notesField,
      ];
  return (
    <>
      <AccountHeader
        icon={id ? ContactRound : UserPlus}
        title={id ? 'Chỉnh sửa tài khoản' : 'Cấp tài khoản nhân viên'}
        description={
          id
            ? 'Cập nhật thông tin hồ sơ của nhân viên.'
            : 'Chọn cách gửi thông tin đăng nhập và điền hồ sơ nhân viên.'
        }
        actions={
          <RouteButton to={id ? '/users/' + id : '/users'}>
            <ArrowLeft size={16} /> Quay lại
          </RouteButton>
        }
      />
      <div className={styles.accountForm}>
        <Panel
          title={
            <>
              <ContactRound size={18} aria-hidden="true" /> Thông tin tài khoản
            </>
          }
        >
          <Form
            fields={extended}
            values={(req.data?.data ?? { role: 'ENGINEER' }) as Row}
            beforeFields={
              !id && (
                <fieldset className={styles.methods} disabled={state.isLoading}>
                  <legend>Cách cấp tài khoản</legend>
                  <div className={styles.methodGrid}>
                    {issueModes.map(({ value, icon: Icon, label, description }) => (
                      <label key={value} className={styles.method}>
                        <span className={styles.methodIcon} aria-hidden="true">
                          <Icon size={22} />
                        </span>
                        <span className={styles.methodText}>
                          <strong>{label}</strong>
                          <span>{description}</span>
                        </span>
                        <input
                          type="radio"
                          name="issue-mode"
                          value={value}
                          checked={mode === value}
                          onChange={() => setMode(value)}
                        />
                      </label>
                    ))}
                  </div>
                </fieldset>
              )
            }
            onSubmit={async (values) => {
              const result = await save({
                url: id ? '/users/' + id : '/users',
                method: id ? 'PATCH' : 'POST',
                body: id ? values : { ...values, mode },
                invalidate: ['Users'],
              });
              if (result.data)
                navigate('/users/' + (result.data.data as Row)._id, {
                  state: { delivery: (result.data.data as Row).emailDelivery },
                });
            }}
            busy={state.isLoading}
            error={state.error}
            submit={id ? 'Lưu thay đổi' : 'Cấp tài khoản'}
          >
            {!id && mode === 'temporary' && (
              <p className={styles.formNote}>
                <KeyRound size={17} aria-hidden="true" />
                Để trống ô mật khẩu tạm để hệ thống tự tạo và gửi qua email.
              </p>
            )}
          </Form>
        </Panel>
      </div>
    </>
  );
}
export function UserDetail() {
  const { id } = useParams(),
    navigate = useNavigate(),
    self = useUser();
  const req = useReadQuery({ url: '/users/' + id, tag: 'Users' });
  const user = req.data?.data as Row | undefined;
  const navigation = useLocation();
  const [role, setRole] = useState(''),
    [delivery, setDelivery] = useState<string | null>(navigation.state?.delivery ?? null);
  if (req.isLoading) return <Loading />;
  if (req.error || !user) return <ErrorState error={req.error} />;
  const command = (
    suffix: string,
    method: 'POST' | 'PATCH' | 'DELETE' = 'POST',
    body?: unknown,
  ): Command => ({
    url: '/users/' + id + suffix,
    method,
    body,
    invalidate: ['Users'],
  });
  const notify = (data: unknown) => setDelivery(text((data as Row).emailDelivery));
  const name = text(user.name, 'Tài khoản');
  const nameParts = name.trim().split(/\s+/);
  const initials = [nameParts[0], nameParts.length > 1 ? nameParts.at(-1) : '']
    .map((part) => part?.charAt(0))
    .join('')
    .toLocaleUpperCase('vi-VN');
  const currentRole = text(user.role, '');
  const statusAction =
    user.status === 'ACTIVE' ? actions.lock : user.status === 'DISABLED' ? actions.enable : actions.unlock;
  const StatusIcon = statusAction.icon;
  return (
    <div className={styles.detailPage}>
      <Link className={styles.detailBack} to="/users">
        <ArrowLeft size={17} aria-hidden="true" /> Danh sách tài khoản
      </Link>
      <header className={styles.detailHero}>
        <div className={styles.detailIdentity}>
          <span className={styles.detailAvatar} aria-hidden="true">
            {initials}
          </span>
          <div className={styles.detailTitle}>
            <h1>{name}</h1>
            <div className={styles.detailBadges}>
              <Status value={user.status} />
              <span className={styles.role} data-role={currentRole}>
                {labels[currentRole] ?? text(user.role)}
              </span>
            </div>
          </div>
        </div>
        <RouteButton to={'/users/' + id + '/edit'} primary>
          <Pencil size={16} aria-hidden="true" /> Sửa thông tin
        </RouteButton>
      </header>
      <div className={styles.detailGrid}>
        <Panel
          title={
            <>
              <ContactRound size={18} aria-hidden="true" /> Hồ sơ tài khoản
            </>
          }
        >
          <dl className={styles.profileDetails}>
            {profileFields.map(({ key, label, icon: Icon }) => (
              <div key={key} className={styles.profileField}>
                <dt>
                  <span className={styles.profileIcon} aria-hidden="true">
                    <Icon size={18} />
                  </span>
                  {label}
                </dt>
                <dd>{text(user[key])}</dd>
              </div>
            ))}
            <div className={styles.profileNotes}>
              <dt>Ghi chú</dt>
              <dd>{text(user.notes, 'Chưa có ghi chú')}</dd>
            </div>
          </dl>
        </Panel>
        <Panel
          title={
            <>
              <ShieldCheck size={18} aria-hidden="true" /> Quyền truy cập
            </>
          }
        >
          {id !== self?._id && (
            <>
              <div className={styles.accessGroup}>
                <div className={styles.roleControl}>
                  <label htmlFor="detail-role">Vai trò tài khoản</label>
                  <div className="actions">
                    <select
                      id="detail-role"
                      value={role || currentRole}
                      onChange={(e) => setRole(e.target.value)}
                    >
                      {options(roles).map((o) => (
                        <option value={o.value} key={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                    {role && role !== user.role && (
                      <Action
                        command={command('/role', 'PATCH', { role })}
                        confirm="Thay đổi vai trò và thu hồi các phiên đang hoạt động?"
                        onSuccess={() => setRole('')}
                      >
                        Đổi vai trò
                      </Action>
                    )}
                  </div>
                </div>
              </div>
              <div className={styles.accessGroup}>
                <h3>Trạng thái tài khoản</h3>
                <div className="actions">
                  {user.status !== 'PENDING_ACTIVATION' && (
                    <Action
                      command={command('/status', 'PATCH', {
                        status: user.status === 'ACTIVE' ? 'LOCKED' : 'ACTIVE',
                      })}
                      confirm="Cập nhật trạng thái truy cập tài khoản?"
                    >
                      <StatusIcon size={16} aria-hidden="true" /> {statusAction.label}
                    </Action>
                  )}
                  {user.status !== 'DISABLED' && (
                    <Action
                      command={command('', 'DELETE')}
                      danger
                      confirm="Chuyển tài khoản sang trạng thái Vô hiệu hóa và thu hồi các phiên đăng nhập?"
                    >
                      <Archive size={16} aria-hidden="true" /> Lưu trữ
                    </Action>
                  )}
                </div>
              </div>
            </>
          )}
          <div className={styles.accessGroup}>
            <h3>Mật khẩu và phiên đăng nhập</h3>
            <div className="actions">
              {user.status === 'ACTIVE' && (
                <Action
                  command={command('/reset-password')}
                  confirm="Gửi liên kết đặt lại mật khẩu đến nhân viên?"
                  onSuccess={notify}
                >
                  <KeyRound size={16} aria-hidden="true" /> Đặt lại mật khẩu
                </Action>
              )}
              {user.status === 'PENDING_ACTIVATION' && (
                <Action command={command('/resend-activation')} onSuccess={notify}>
                  <MailCheck size={16} aria-hidden="true" /> Gửi lại kích hoạt
                </Action>
              )}
              <Action
                command={command('/revoke-sessions')}
                confirm="Kết thúc mọi phiên đăng nhập của tài khoản này?"
                onSuccess={() => {
                  if (id === self?._id) navigate('/login');
                }}
              >
                <ShieldOff size={16} aria-hidden="true" /> Thu hồi phiên
              </Action>
            </div>
          </div>
          {delivery && (
            <div className={'feedback ' + (delivery === 'SENT' ? 'success' : 'failure')}>
              {delivery === 'SENT'
                ? 'Đã gửi email'
                : user.status === 'PENDING_ACTIVATION'
                  ? 'Chưa gửi được email. Chọn Gửi lại kích hoạt để thử lại.'
                  : 'Chưa gửi được email. Chọn Đặt lại mật khẩu để gửi liên kết thiết lập mật khẩu.'}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
