import { createContext, useCallback, useContext } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../services/api.js';

const AuthContext = createContext(null);

// Session state comes from GET /auth/me (HttpOnly cookie). No token is ever
// stored in localStorage.
export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const meQuery = useQuery({
    queryKey: ['me'],
    queryFn: () => api.me(),
    retry: false,
    staleTime: 30_000,
  });

  const login = useCallback(
    async (email, password) => {
      const user = await api.login(email, password);
      // A pending startup session probe must not overwrite the successful login.
      await queryClient.cancelQueries({ queryKey: ['me'], exact: true });
      queryClient.setQueryData(['me'], user);
      return user;
    },
    [queryClient]
  );

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } finally {
      queryClient.setQueryData(['me'], null);
      queryClient.removeQueries();
    }
  }, [queryClient]);

  const value = {
    user: meQuery.data || null,
    isLoading: meQuery.isLoading,
    login,
    logout,
    refresh: () => meQuery.refetch(),
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
