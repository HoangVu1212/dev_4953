import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAppSelector, useUser } from '../../app/store';
import type { Permission, Role } from '../../features/auth/auth.types';
import { Loading } from '../ui';
export function ProtectedRoute() {
  const auth = useAppSelector((s) => s.auth),
    location = useLocation();
  if (!auth.ready) return <Loading />;
  if (!auth.session) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (auth.session.user.mustChangePassword && location.pathname !== '/change-password')
    return <Navigate to="/change-password" replace />;
  return <Outlet />;
}
export function PermissionGuard({
  permission,
  children,
  redirect = false,
}: {
  permission: Permission;
  children?: ReactNode;
  redirect?: boolean;
}) {
  const user = useUser();
  return user?.permissions.includes(permission) ? (
    (children ?? <Outlet />)
  ) : redirect ? (
    <Navigate to="/403" replace />
  ) : null;
}
export function RoleGuard({ roles, children }: { roles: Role[]; children?: ReactNode }) {
  const user = useUser();
  return user && roles.includes(user.role) ? (children ?? <Outlet />) : <Navigate to="/403" replace />;
}
