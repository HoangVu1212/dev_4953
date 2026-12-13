import { configureStore } from '@reduxjs/toolkit';
import { useDispatch, useSelector } from 'react-redux';
import { setupListeners } from '@reduxjs/toolkit/query';
import { api } from '../shared/api/api';
import { authSlice } from '../features/auth/auth.slice';
export const store = configureStore({
  reducer: { auth: authSlice.reducer, [api.reducerPath]: api.reducer },
  middleware: (getDefault) =>
    getDefault({
      serializableCheck: {
        ignoredActions: ['api/executeMutation/fulfilled'],
        ignoredPaths: ['api.mutations'],
      },
    }).concat(api.middleware),
});
setupListeners(store.dispatch);
export type State = ReturnType<typeof store.getState>;
export const useAppSelector = useSelector.withTypes<State>();
export const useAppDispatch = useDispatch.withTypes<typeof store.dispatch>();
export const useUser = () => useAppSelector((state) => state.auth.session?.user);
