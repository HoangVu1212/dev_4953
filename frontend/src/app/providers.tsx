import { useEffect, type ReactNode } from 'react';
import { Provider } from 'react-redux';
import { io } from 'socket.io-client';
import { api, socketUrl, type Tag } from '../shared/api/api';
import { useBootstrapMutation, useCurrentUserQuery } from '../features/auth/auth.api';
import { signedOut } from '../features/auth/auth.slice';
import { store, useAppDispatch, useAppSelector } from './store';
const updates: Record<string, Tag[]> = {
  'inventory:updated': ['Stock', 'Dashboard', 'Sheets'],
  'inventory:low-stock': ['Stock', 'Dashboard', 'Notifications'],
  'inventory:transaction-created': ['Stock', 'Dashboard'],
  'tool:updated': ['Tools', 'Modes', 'Stock', 'Dashboard', 'Sheets'],
  'drawing:updated': ['Drawings', 'Stages', 'Dashboard'],
  'production-stage:updated': ['Stages', 'Drawings', 'Dashboard'],
  'tool-sheet:updated': ['Sheets', 'Stages', 'Drawings', 'Dashboard'],
  'tool-sheet:approved': ['Sheets', 'Stages', 'Drawings', 'Dashboard'],
  'tool-sheet:revision-created': ['Sheets', 'Dashboard'],
  'notification:new': ['Notifications'],
};
function Runtime({ children }: { children: ReactNode }) {
  const auth = useAppSelector((s) => s.auth);
  const dispatch = useAppDispatch();
  const [bootstrap] = useBootstrapMutation();
  // This query refreshes an expiring access token while a signed-in tab remains idle.
  useCurrentUserQuery(undefined, {
    skip: !auth.session,
    pollingInterval: 60_000,
    skipPollingIfUnfocused: true,
  });
  useEffect(() => {
    if (!auth.ready) void bootstrap();
  }, [auth.ready, bootstrap]);
  const token = auth.session?.accessToken,
    temporary = auth.session?.user.mustChangePassword;
  useEffect(() => {
    if (!token || temporary) return;
    const socket = io(socketUrl, { auth: { token }, withCredentials: true });
    for (const [event, tags] of Object.entries(updates))
      socket.on(event, () => dispatch(api.util.invalidateTags(tags)));
    socket.on('account:locked', () => {
      dispatch(signedOut());
      dispatch(api.util.resetApiState());
    });
    socket.on('disconnect', (reason) => {
      if (reason === 'io server disconnect') void bootstrap();
    });
    return () => {
      socket.disconnect();
    };
  }, [token, temporary, dispatch, bootstrap]);
  return children;
}
export function Providers({ children }: { children: ReactNode }) {
  return (
    <Provider store={store}>
      <Runtime>{children}</Runtime>
    </Provider>
  );
}
