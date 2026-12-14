import { useEffect, useRef, useState } from 'react';
import { NavLink, Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  Boxes,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Database,
  Factory,
  FileStack,
  Gauge,
  KeyRound,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Calculator,
  Settings,
  UserRound,
  Users,
  Wrench,
  X,
  type LucideIcon,
} from 'lucide-react';
import logo from '../assets/nakano.svg';
import { socketUrl, useReadQuery } from '../shared/api/api';
import { useLogoutMutation } from '../features/auth/auth.api';
import type { Permission } from '../features/auth/auth.types';
import { useUser } from '../app/store';
import { ErrorState, labels } from '../shared/ui';
import styles from './MainLayout.module.css';

type NavItem = { to: string; name: string; icon: LucideIcon; permission?: Permission };
const groups: { title: string; items: NavItem[] }[] = [
  { title: 'Điều hành', items: [{ to: '/dashboard', name: 'Tổng quan', icon: Gauge }] },
  {
    title: 'Sản xuất',
    items: [
      { to: '/drawings', name: 'Bản vẽ & công đoạn', icon: FileStack },
      { to: '/tool-sheets', name: 'Phiếu tác nghiệp', icon: ClipboardList },
    ],
  },
  {
    title: 'Dao cụ & vật tư',
    items: [
      { to: '/tools', name: 'Danh mục dao cụ', icon: Wrench },
      { to: '/cutting-parameters', name: 'Máy tính tốc độ cắt CNC', icon: Calculator },
      { to: '/inventory', name: 'Kho dao', icon: Boxes },
    ],
  },
  {
    title: 'Quản trị',
    items: [
      { to: '/users', name: 'Tài khoản', icon: Users, permission: 'MANAGE_USERS' },
      { to: '/backups', name: 'Sao lưu & khôi phục', icon: Database, permission: 'MANAGE_USERS' },
      { to: '/settings', name: 'Thiết lập hệ thống', icon: Settings, permission: 'MANAGE_USERS' },
    ],
  },
];

const standalone: Record<string, string> = {
  '/profile': 'Hồ sơ cá nhân',
  '/change-password': 'Đổi mật khẩu',
  '/notifications': 'Thông báo',
  '/403': 'Quyền truy cập',
  '/404': 'Không tìm thấy trang',
};

export function MainLayout() {
  const user = useUser();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [online, setOnline] = useState<boolean | null>(null);
  const drawer = useRef<HTMLDialogElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [logout, { error, isLoading }] = useLogoutMutation();
  const temporary = Boolean(user?.mustChangePassword);
  const { data } = useReadQuery(
    { url: '/notifications/unread-count', tag: 'Notifications' },
    { skip: temporary },
  );
  const { data: stock } = useReadQuery({ url: '/inventory/summary', tag: 'Stock' }, { skip: temporary });
  const count = (data?.data as { count?: number })?.count ?? 0;
  const low = (stock?.data as { low?: number })?.low ?? 0;
  const item = groups
    .flatMap((group) => group.items)
    .find(({ to }) => pathname === to || pathname.startsWith(to + '/'));
  const section = item?.name ?? standalone[pathname] ?? 'Hệ thống CNC';
  const connectionLabel = online === null ? 'Đang kiểm tra' : online ? 'Đã kết nối' : 'Mất kết nối';

  useEffect(() => {
    const controller = new AbortController();
    async function check() {
      try {
        const result = await fetch(socketUrl + '/health', { signal: controller.signal });
        setOnline(result.ok);
      } catch {
        if (!controller.signal.aborted) setOnline(false);
      }
    }
    void check();
    const timer = setInterval(() => void check(), 20000);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, []);

  useEffect(() => {
    const dialog = drawer.current;
    if (mobile && !dialog?.open) dialog?.showModal();
    if (!mobile && dialog?.open) dialog.close();
  }, [mobile]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 901px)');
    const closeOnDesktop = () => {
      if (desktop.matches) setMobile(false);
    };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  const navigation = (onNavigate?: () => void) => (
    <nav aria-label="Danh mục hệ thống" className={styles.navigation}>
      {groups.map((group) => {
        const items = group.items.filter(
          ({ permission }) => !permission || user?.permissions.includes(permission),
        );
        if (!items.length) return null;
        return (
          <div className={styles.group} key={group.title}>
            <h2>{group.title}</h2>
            {items.map(({ to, name, icon: Icon }) => (
              <NavLink key={to} to={to} title={name} aria-label={name} onClick={onNavigate}>
                <Icon size={18} strokeWidth={1.75} />
                <span>{name}</span>
                {to === '/inventory' && low > 0 && <b title={low + ' mã dao tồn thấp'}>{low}</b>}
              </NavLink>
            ))}
          </div>
        );
      })}
    </nav>
  );

  const connection = (
    <div className={styles.connection} data-online={online ?? 'checking'} title={connectionLabel}>
      <span className={styles.connectionIcon} aria-hidden="true">
        <Activity size={16} />
      </span>
      <span>{connectionLabel}</span>
    </div>
  );

  const brand = (abbreviated = false, onClick?: () => void) => (
    <Link
      to="/dashboard"
      aria-label="Nakano Precision · Tổng quan CNC"
      title="Tổng quan CNC"
      onClick={onClick}
    >
      {abbreviated ? <Factory size={23} aria-hidden="true" /> : <img src={logo} alt="" />}
    </Link>
  );

  return (
    <div className={styles.shell}>
      <a className={styles.skipLink + ' no-print'} href="#workspace-content">
        Chuyển đến nội dung chính
      </a>
      {!temporary && (
        <aside className={[styles.sidebar, collapsed ? styles.collapsed : '', 'no-print'].join(' ')}>
          <div className={styles.sideBrand}>{brand(collapsed)}</div>
          {navigation()}
          <div className={styles.sideFooter}>{connection}</div>
        </aside>
      )}
      {!temporary && (
        <dialog
          ref={drawer}
          id="mobile-navigation"
          className={styles.drawer + ' no-print'}
          aria-label="Danh mục hệ thống"
          onClose={() => {
            setMobile(false);
            menuButton.current?.focus();
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) setMobile(false);
          }}
        >
          <div className={styles.drawerBody}>
            <div className={styles.sideBrand}>
              {brand(false, () => setMobile(false))}
              <button
                type="button"
                className="icon-button"
                aria-label="Đóng điều hướng"
                onClick={() => setMobile(false)}
              >
                <X size={19} />
              </button>
            </div>
            {navigation(() => setMobile(false))}
            <div className={styles.sideFooter}>{connection}</div>
          </div>
        </dialog>
      )}
      <div className={styles.workspace}>
        <header className={styles.header + ' no-print'}>
          <div className={styles.context}>
            {!temporary && (
              <>
                <button
                  className={styles.collapseButton + ' icon-button'}
                  type="button"
                  aria-label={collapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
                  aria-expanded={!collapsed}
                  onClick={() => setCollapsed(!collapsed)}
                >
                  {collapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
                </button>
                <button
                  ref={menuButton}
                  className={styles.mobileToggle + ' icon-button'}
                  type="button"
                  aria-label="Mở điều hướng"
                  aria-controls="mobile-navigation"
                  aria-expanded={mobile}
                  onClick={() => setMobile(true)}
                >
                  <Menu size={20} />
                </button>
              </>
            )}
            <nav aria-label="Đường dẫn hiện tại" className={styles.breadcrumb}>
              {!temporary && (
                <>
                  <Link to="/dashboard">Xưởng CNC</Link>
                  <ChevronRight size={14} aria-hidden="true" />
                </>
              )}
              <span aria-current="page">{section}</span>
            </nav>
          </div>
          <div className={styles.account}>
            {!temporary && (
              <NavLink
                className={styles.bell}
                to="/notifications"
                aria-label={'Thông báo chưa đọc: ' + count}
                title="Thông báo"
              >
                <Bell size={19} />
                {count > 0 && (
                  <b>
                    {Math.min(count, 99)}
                    {count > 99 ? '+' : ''}
                  </b>
                )}
              </NavLink>
            )}
            <details
              key={pathname}
              className={styles.user}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.currentTarget.open = false;
                  event.currentTarget.querySelector('summary')?.focus();
                }
              }}
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
              }}
            >
              <summary aria-label="Menu tài khoản">
                <span className={styles.avatar} aria-hidden="true">
                  {user?.name.slice(0, 1).toUpperCase() || <UserRound size={17} />}
                </span>
                <span className={styles.userIdentity}>
                  <strong>{user?.name}</strong>
                  <small>{labels[user?.role ?? '']}</small>
                </span>
                <ChevronDown className={styles.userChevron} size={15} />
              </summary>
              <div className={styles.userMenu}>
                {!temporary && (
                  <Link to="/profile">
                    <UserRound size={16} />
                    Hồ sơ cá nhân
                  </Link>
                )}
                <Link to="/change-password">
                  <KeyRound size={16} />
                  Đổi mật khẩu
                </Link>
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={async () => {
                    try {
                      await logout().unwrap();
                      navigate('/login', { replace: true });
                    } catch {
                      /* feedback below */
                    }
                  }}
                >
                  <LogOut size={16} />
                  {isLoading ? 'Đang đăng xuất…' : 'Đăng xuất'}
                </button>
              </div>
            </details>
          </div>
        </header>
        <main className={styles.content} id="workspace-content" tabIndex={-1}>
          {error && <ErrorState error={error} />}
          <Outlet />
        </main>
      </div>
    </div>
  );
}
