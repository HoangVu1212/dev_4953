import { api, type Response } from '../../shared/api/api';
import { authenticated, signedOut } from './auth.slice';
import type { Session, User } from './auth.types';

export const authApi = api.injectEndpoints({
  endpoints: (b) => ({
    login: b.mutation<Response<Session>, { email: string; password: string }>({
      query: (body) => ({ url: '/auth/login', method: 'POST', body }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(authenticated(data.data));
        } catch {
          /* form presents error */
        }
      },
    }),
    bootstrap: b.mutation<unknown, void>({ query: () => ({ url: '/auth/refresh', method: 'POST' }) }),
    logout: b.mutation<Response<null>, void>({
      query: () => ({ url: '/auth/logout', method: 'POST' }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;
          dispatch(signedOut());
          dispatch(api.util.resetApiState());
        } catch {
          /* view presents error */
        }
      },
    }),
    currentUser: b.query<Response<User>, void>({ query: () => '/auth/me' }),
  }),
});

export const { useLoginMutation, useBootstrapMutation, useLogoutMutation, useCurrentUserQuery } = authApi;
