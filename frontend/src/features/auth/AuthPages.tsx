import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Headset, LockKeyhole, Mail, UserRound } from 'lucide-react';
import { z } from 'zod';
import logo from '../../assets/nakano.svg';
import workshop from '../../assets/cnc-workshop.jpg';
import './auth.css';
import { api, useCommandMutation } from '../../shared/api/api';
import { useWorkspaceBranding } from '../../shared/api/workspaceBranding';
import { authApi, useLoginMutation } from './auth.api';
import { signedOut } from './auth.slice';
import { ErrorState, Heading, labels, Panel } from '../../shared/ui';
import { Form } from '../../shared/form';
import { useAppDispatch, useAppSelector, useUser } from '../../app/store';

const signIn = z.object({
  email: z.string().email('Email không hợp lệ'),
  password: z.string().min(1, 'Nhập mật khẩu'),
});
const defaultWorkspaceName = 'NAKANO PRECISION - CHI NHÁNH QUẢNG NAM';

function AuthFrame({
  title,
  description,
  children,
  loginPage = false,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  loginPage?: boolean;
}) {
  const { workspaceName, contact } = useWorkspaceBranding();
  const displayedName = workspaceName ?? (loginPage ? defaultWorkspaceName : undefined);

  return (
    <main className={loginPage ? 'auth-screen auth-screen-login' : 'auth-screen'}>
      <div className="auth-shell">
        <div className="auth-visual">
          <img src={workshop} alt="" />
        </div>
        <div className="auth-content">
          <div className="auth-brand">
            <img
              className="login-logo"
              src={logo}
              alt={displayedName === defaultWorkspaceName ? '' : 'Nakano Precision – Chi nhánh Quảng Nam'}
            />
            {displayedName && <p className="auth-workspace-name">{displayedName}</p>}
          </div>
          <section className="auth-card" aria-labelledby="auth-title">
            <h1 id="auth-title">{title}</h1>
            {description && <p className="auth-description">{description}</p>}
            {children}
          </section>
          <footer>
            {contact && (
              <p className="auth-support">
                <Headset size={16} aria-hidden="true" />
                <span>
                  <strong>Hỗ trợ</strong> {contact}
                </span>
              </p>
            )}
            <p>© Nakano Precision · Hệ thống nội bộ</p>
          </footer>
        </div>
      </div>
    </main>
  );
}
export function Login() {
  const auth = useAppSelector((s) => s.auth);
  const [reveal, setReveal] = useState(false),
    [login, { isLoading, error }] = useLoginMutation();
  const { state } = useLocation();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof signIn>>({ resolver: zodResolver(signIn) });
  if (auth.session)
    return (
      <Navigate
        to={
          auth.session.user.mustChangePassword
            ? '/change-password'
            : state?.from?.startsWith('/') && !state.from.startsWith('//')
              ? state.from
              : '/dashboard'
        }
        replace
      />
    );
  return (
    <AuthFrame title="Đăng nhập" loginPage>
      <form
        className="auth-form"
        noValidate
        onSubmit={handleSubmit(async (data) => {
          try {
            await login(data).unwrap();
          } catch {
            /* feedback below */
          }
        })}
      >
        <div className="auth-field">
          <label htmlFor="login-email">Email</label>
          <div className="input-icon">
            <Mail size={18} aria-hidden="true" />
            <input
              id="login-email"
              type="email"
              autoComplete="username"
              placeholder="ten@congty.com"
              aria-describedby={errors.email ? 'login-email-error' : undefined}
              aria-invalid={Boolean(errors.email)}
              {...register('email')}
            />
          </div>
          {errors.email && (
            <small id="login-email-error" className="field-error">
              {errors.email.message}
            </small>
          )}
        </div>
        <div className="auth-field auth-password-field">
          <label htmlFor="login-password">Mật khẩu</label>
          <div className="input-icon">
            <LockKeyhole size={18} aria-hidden="true" />
            <input
              id="login-password"
              type={reveal ? 'text' : 'password'}
              autoComplete="current-password"
              aria-describedby={errors.password ? 'login-password-error' : undefined}
              aria-invalid={Boolean(errors.password)}
              {...register('password')}
            />
            <button
              type="button"
              className="icon-button"
              aria-label={reveal ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              aria-controls="login-password"
              onClick={() => setReveal((visible) => !visible)}
            >
              {reveal ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          {errors.password && (
            <small id="login-password-error" className="field-error">
              {errors.password.message}
            </small>
          )}
          <Link className="auth-forgot" to="/forgot-password">
            Quên mật khẩu?
          </Link>
        </div>
        {error && <ErrorState error={error} />}
        <button type="submit" className="primary login-button" disabled={isLoading || !auth.ready}>
          {isLoading ? 'Đang đăng nhập…' : 'Đăng nhập'}
          {!isLoading && <ArrowRight size={18} aria-hidden="true" />}
        </button>
      </form>
    </AuthFrame>
  );
}
export function PasswordLink({ mode }: { mode: 'forgot' | 'reset' | 'activate' }) {
  const location = useLocation(),
    [submit, { data, isLoading, error }] = useCommandMutation();
  const token =
    new URLSearchParams(location.hash.slice(1)).get('token') ??
    new URLSearchParams(location.search).get('token');
  const title =
    mode === 'forgot' ? 'Quên mật khẩu' : mode === 'reset' ? 'Đặt lại mật khẩu' : 'Kích hoạt tài khoản';
  return (
    <AuthFrame
      title={title}
      description={
        mode === 'forgot'
          ? 'Nhập email tài khoản để nhận liên kết đặt lại mật khẩu.'
          : 'Chọn mật khẩu mới có ít nhất 10 ký tự cho tài khoản của bạn.'
      }
    >
      {data ? (
        <div className="feedback success" role="status">
          {mode === 'forgot'
            ? 'Nếu địa chỉ đủ điều kiện, hệ thống sẽ gửi liên kết qua email.'
            : 'Đã thiết lập mật khẩu. Bạn có thể đăng nhập.'}
        </div>
      ) : mode !== 'forgot' && !token ? (
        <div className="feedback failure">Liên kết thiếu mã xác thực.</div>
      ) : (
        <Form
          fields={
            mode === 'forgot'
              ? [{ key: 'email', label: 'Email tài khoản', type: 'email', required: true }]
              : [
                  {
                    key: 'password',
                    label: 'Mật khẩu mới',
                    type: 'password',
                    min: 10,
                    max: 72,
                    required: true,
                  },
                ]
          }
          onSubmit={async (values) => {
            await submit({
              url:
                '/auth/' +
                (mode === 'forgot' ? 'forgot-password' : mode === 'reset' ? 'reset-password' : 'activate'),
              body: { ...values, ...(token && { token }) },
            });
          }}
          busy={isLoading}
          error={error}
          submit={mode === 'forgot' ? 'Gửi liên kết' : 'Lưu mật khẩu'}
        />
      )}
      <Link className="auth-return" to="/login">
        <ArrowLeft size={16} /> Quay lại đăng nhập
      </Link>
    </AuthFrame>
  );
}
export function Profile() {
  const user = useUser(),
    dispatch = useAppDispatch();
  const [save, { isLoading, error, isSuccess }] = useCommandMutation();
  return (
    <div className="account-settings">
      <Heading title="Hồ sơ cá nhân" />
      <Panel>
        {user && (
          <div className="profile-identity">
            <span aria-hidden="true">
              <UserRound size={22} />
            </span>
            <div>
              <p className="profile-name">{user.name}</p>
              <p className="profile-meta">
                {user.email} · {labels[user.role]}
              </p>
            </div>
          </div>
        )}
        <Form
          values={{ ...user }}
          fields={[
            { key: 'name', label: 'Họ và tên', required: true },
            { key: 'phone', label: 'Số điện thoại' },
          ]}
          busy={isLoading}
          error={error}
          onSubmit={async (body) => {
            const result = await save({ url: '/auth/me', method: 'PATCH', body });
            if ('data' in result && result.data) await dispatch(authApi.endpoints.bootstrap.initiate());
          }}
        />
        {isSuccess && (
          <div className="feedback success" role="status">
            Đã cập nhật hồ sơ
          </div>
        )}
      </Panel>
    </div>
  );
}
export function ChangePassword() {
  const user = useUser(),
    dispatch = useAppDispatch(),
    navigate = useNavigate();
  const [save, { isLoading, error }] = useCommandMutation();
  return (
    <div className="account-settings password-settings">
      <Heading
        title="Đổi mật khẩu"
        description={
          user?.mustChangePassword
            ? 'Hãy thay mật khẩu tạm thời trước khi vào hệ thống. Mật khẩu mới cần ít nhất 10 ký tự.'
            : 'Mật khẩu mới cần ít nhất 10 ký tự. Bạn sẽ đăng nhập lại sau khi lưu.'
        }
      />
      <Panel>
        <Form
          fields={[
            { key: 'currentPassword', label: 'Mật khẩu hiện tại', type: 'password', required: true, max: 72 },
            { key: 'password', label: 'Mật khẩu mới', type: 'password', required: true, min: 10, max: 72 },
          ]}
          onSubmit={async (body) => {
            const result = await save({ url: '/auth/change-password', body });
            if ('data' in result) {
              dispatch(signedOut());
              dispatch(api.util.resetApiState());
              navigate('/login', { replace: true });
            }
          }}
          busy={isLoading}
          error={error}
          submit="Đổi mật khẩu"
        />
      </Panel>
    </div>
  );
}
