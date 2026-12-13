import { createBrowserRouter, Navigate, Outlet } from 'react-router-dom';
import { ArrowLeft, FileQuestion, ShieldAlert } from 'lucide-react';
import { MainLayout } from '../layouts/MainLayout';
import { PermissionGuard, ProtectedRoute } from '../shared/guards';
import { RouteButton } from '../shared/ui';
import { Login, PasswordLink, Profile, ChangePassword } from '../features/auth/AuthPages';
import { Dashboard } from '../features/dashboard/Dashboard';
import { Drawings, DrawingDetail } from '../features/drawings/Drawings';
import { Stages } from '../features/production-stages/Stages';
import { NewSheet, OperatorList, Revisions, SheetPage, Sheets } from '../features/tool-sheets/Sheets';
import { Tools, ToolDetail, ToolForm } from '../features/tools/Tools';
import { Cutting } from '../features/cutting-parameters/Cutting';
import { Inventory, Transactions } from '../features/inventory/Inventory';
import { Users, UserDetail, UserForm } from '../features/users/Users';
import { BulkInvite } from '../features/users/BulkInvite';
import { Notifications } from '../features/notifications/Notifications';
import { Backups, Settings } from '../features/backups/Backups';
function ErrorPage({ code }: { code: 403 | 404 }) {
  const denied = code === 403;
  return (
    <section className="panel page-error">
      <span className="empty-icon" aria-hidden="true">
        {denied ? <ShieldAlert size={24} /> : <FileQuestion size={24} />}
      </span>
      <h1>{denied ? 'Truy cập bị từ chối' : 'Không tìm thấy trang'}</h1>
      <p>
        {denied
          ? 'Tài khoản của bạn chưa có quyền truy cập trang này.'
          : 'Kiểm tra lại đường dẫn hoặc quay về trang tổng quan.'}
      </p>
      <RouteButton to="/dashboard" primary>
        <ArrowLeft size={16} aria-hidden="true" /> Về tổng quan
      </RouteButton>
    </section>
  );
}
export const router = createBrowserRouter([
  { path: '/login', element: <Login /> },
  { path: '/forgot-password', element: <PasswordLink mode="forgot" /> },
  { path: '/reset-password', element: <PasswordLink mode="reset" /> },
  { path: '/activate-account', element: <PasswordLink mode="activate" /> },
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <MainLayout />,
        children: [
          { index: true, element: <Navigate to="/dashboard" replace /> },
          { path: '/dashboard', element: <Dashboard /> },
          { path: '/drawings', element: <Drawings /> },
          { path: '/drawings/:id', element: <DrawingDetail /> },
          { path: '/drawings/:id/stages', element: <Stages /> },
          { path: '/tool-sheets', element: <Sheets /> },
          {
            path: '/tool-sheets/create',
            element: (
              <PermissionGuard permission="EDIT_PROCESS" redirect>
                <NewSheet />
              </PermissionGuard>
            ),
          },
          { path: '/tool-sheets/:id', element: <SheetPage /> },
          { path: '/tool-sheets/:id/print', element: <SheetPage print /> },
          { path: '/tool-sheets/:id/revisions', element: <Revisions /> },
          { path: '/tool-sheets/:id/operator-list', element: <OperatorList /> },
          { path: '/tools', element: <Tools /> },
          { path: '/tools/:id', element: <ToolDetail /> },
          {
            element: (
              <PermissionGuard permission="EDIT_TOOLS" redirect>
                <Outlet />
              </PermissionGuard>
            ),
            children: [
              { path: '/tools/create', element: <ToolForm /> },
              { path: '/tools/:id/edit', element: <ToolForm /> },
            ],
          },
          { path: '/cutting-parameters', element: <Cutting /> },
          { path: '/inventory', element: <Inventory /> },
          { path: '/inventory/alerts', element: <Inventory alerts /> },
          {
            element: (
              <PermissionGuard permission="MANAGE_STOCK" redirect>
                <Outlet />
              </PermissionGuard>
            ),
            children: [
              { path: '/inventory/transactions', element: <Transactions /> },
              { path: '/inventory/price-history', element: <Transactions price /> },
            ],
          },
          {
            element: (
              <PermissionGuard permission="MANAGE_USERS" redirect>
                <Outlet />
              </PermissionGuard>
            ),
            children: [
              { path: '/users', element: <Users /> },
              { path: '/users/create', element: <UserForm /> },
              { path: '/users/invite-bulk', element: <BulkInvite /> },
              { path: '/users/:id', element: <UserDetail /> },
              { path: '/users/:id/edit', element: <UserForm /> },
              { path: '/backups', element: <Backups /> },
              { path: '/settings', element: <Settings /> },
            ],
          },
          { path: '/notifications', element: <Notifications /> },
          { path: '/profile', element: <Profile /> },
          { path: '/change-password', element: <ChangePassword /> },
          { path: '/403', element: <ErrorPage code={403} /> },
          { path: '/404', element: <ErrorPage code={404} /> },
          { path: '*', element: <Navigate to="/404" replace /> },
        ],
      },
    ],
  },
]);
