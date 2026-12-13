import {
  createApi,
  fetchBaseQuery,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
} from '@reduxjs/toolkit/query/react';
import { authenticated, signedOut, type AuthRootState } from '../../features/auth/auth.slice';
import type { Session } from '../../features/auth/auth.types';
export interface Response<T> {
  success: true;
  message: string;
  data: T;
  meta: { total?: number; page?: number; limit?: number };
}

export const baseUrl = (import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api/v1').replace(/\/$/, '');
export const socketUrl =
  import.meta.env.VITE_SOCKET_URL ??
  new URL(baseUrl, globalThis.location?.origin ?? 'http://localhost:5000').origin;
const raw = fetchBaseQuery({
  baseUrl,
  credentials: 'include',
  prepareHeaders: (headers, { getState }) => {
    const state = (getState() as AuthRootState).auth;
    if (state.session) headers.set('Authorization', 'Bearer ' + state.session.accessToken);
    return headers;
  },
});
let pending: Promise<boolean> | undefined;
const base: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (
  args,
  context,
  options,
) => {
  const url = typeof args === 'string' ? args : args.url;
  const refresh = async () => {
    if (pending) return pending;
    const execute = async () => {
      const response = await raw({ url: '/auth/refresh', method: 'POST' }, context, options);
      if ('data' in response && response.data) {
        context.dispatch(authenticated((response.data as Response<Session>).data));
        return true;
      }
      const wasAuthenticated = Boolean((context.getState() as AuthRootState).auth.session);
      context.dispatch(signedOut());
      if (wasAuthenticated) context.dispatch(api.util.resetApiState());
      return false;
    };
    pending = (
      typeof navigator !== 'undefined' && navigator.locks
        ? navigator.locks.request('nakano-refresh', execute)
        : execute()
    ).finally(() => {
      pending = undefined;
    });
    return pending;
  };
  if (url === '/auth/refresh') {
    const success = await refresh();
    if (success) return { data: { data: (context.getState() as AuthRootState).auth.session } };
    return { error: { status: 401, data: { message: 'Bạn chưa đăng nhập' } } };
  }
  const result = await raw(args, context, options);
  if (result.error?.status !== 401 || (url.startsWith('/auth/') && url !== '/auth/me')) return result;
  if (await refresh()) return raw(args, context, options);
  return result;
};
export const tags = [
  'Tools',
  'Drawings',
  'Stages',
  'Sheets',
  'Stock',
  'Dashboard',
  'Users',
  'Notifications',
  'Backup',
  'Settings',
  'Modes',
] as const;
export type Tag = (typeof tags)[number];
type Read = { url: string; tag?: Tag; params?: Record<string, string | number | undefined> };
export type Command = {
  url: string;
  method?: 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  invalidate?: Tag[];
  key?: string;
};
export interface Row extends Record<string, unknown> {
  _id: string;
}
export const api = createApi({
  reducerPath: 'api',
  baseQuery: base,
  tagTypes: tags,
  refetchOnReconnect: true,
  endpoints: (b) => ({
    list: b.query<Response<Row[]>, Read>({
      query: ({ url, params }) => ({ url, params }),
      providesTags: (_r, _e, args) => (args.tag ? [args.tag] : []),
    }),
    read: b.query<Response<unknown>, Read>({
      query: ({ url, params }) => ({ url, params }),
      providesTags: (_r, _e, args) => (args.tag ? [args.tag] : []),
    }),
    command: b.mutation<Response<unknown>, Command>({
      query: ({ url, method, body, key }) => ({
        url,
        method: method ?? 'POST',
        body,
        headers: key ? { 'Idempotency-Key': key } : undefined,
      }),
      invalidatesTags: (_r, error, arg) => (error ? [] : (arg.invalidate ?? [])),
    }),
    download: b.mutation<{ blob: Blob; name?: string }, string>({
      query: (url) => ({
        url,
        responseHandler: async (response) => {
          if (!response.ok) return response.json();
          const disposition = response.headers.get('content-disposition');
          return { blob: await response.blob(), name: disposition?.match(/filename="([^"]+)"/)?.[1] };
        },
      }),
    }),
  }),
});
export const { useListQuery, useReadQuery, useCommandMutation, useDownloadMutation } = api;
