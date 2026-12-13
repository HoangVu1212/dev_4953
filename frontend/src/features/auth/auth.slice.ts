import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { Session } from './auth.types';
export const authSlice = createSlice({
  name: 'auth',
  initialState: { session: null as Session | null, ready: false },
  reducers: {
    authenticated: (state, action: PayloadAction<Session>) => {
      state.session = action.payload;
      state.ready = true;
    },
    signedOut: (state) => {
      state.session = null;
      state.ready = true;
    },
  },
});
export const { authenticated, signedOut } = authSlice.actions;
export type AuthRootState = { auth: ReturnType<typeof authSlice.reducer> };
