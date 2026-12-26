import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { authApi } from '../api/endpoints';
import { clearLegacySessionStorage } from '../utils/csrf';
import { logger } from '../utils/logger';

const AuthContext = createContext(null);

function clearLegacyAuthState() {
  clearLegacySessionStorage(typeof window !== 'undefined' ? window.localStorage : null);
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    clearLegacyAuthState();

    async function loadCurrentUser() {
      try {
        const { data } = await authApi.me();

        if (active) {
          setUser(data.user);
        }
      } catch (error) {
        logger.info('session_restore_skipped', { status: error.response?.status });
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadCurrentUser();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    function handleExpiredSession() {
      clearLegacyAuthState();
      setUser(null);
      logger.warn('session_expired');
    }

    window.addEventListener('auth:expired', handleExpiredSession);

    return () => {
      window.removeEventListener('auth:expired', handleExpiredSession);
    };
  }, []);

  const login = useCallback(async (credentials) => {
    logger.action('login_attempt', { email: credentials.email });
    const { data } = await authApi.login(credentials);
    setUser(data.user);
    logger.action('login_success', {
      user_id: data.user?.user_id,
      role: data.user?.role,
    });
    return data.user;
  }, []);

  const register = useCallback(async (payload) => {
    logger.action('register_attempt', {
      email: payload.email,
      role: payload.role,
    });
    const { data } = await authApi.register(payload);

    if (data.verification_required) {
      logger.action('register_verification_required', {
        user_id: data.user?.user_id,
        email: data.user?.email,
      });
      return { verificationRequired: true, user: data.user };
    }

    setUser(data.user);
    logger.action('register_success', {
      user_id: data.user?.user_id,
      role: data.user?.role,
    });
    return { user: data.user };
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch (error) {
      logger.warn('logout_request_failed', { status: error.response?.status });
    } finally {
      clearLegacyAuthState();
      setUser(null);
      logger.action('logout');
    }
  }, []);

  const updateProfile = useCallback(async (payload) => {
    const { data } = await authApi.updateProfile(payload);
    setUser(data.user);
    logger.action('profile_updated', { user_id: data.user?.user_id });
    return data.user;
  }, []);

  const refreshUser = useCallback(async () => {
    const { data } = await authApi.me();
    setUser(data.user);
    return data.user;
  }, []);

  const completeOnboarding = useCallback(async (payload) => {
    const { data } = await authApi.completeOnboarding(payload);
    setUser(data.user);
    logger.action('onboarding_completed', {
      user_id: data.user?.user_id,
      role: data.user?.role,
    });
    return data.user;
  }, []);

  const applyUser = useCallback((userData) => {
    setUser(userData);
  }, []);

  const value = useMemo(() => ({
    user,
    loading,
    login,
    register,
    logout,
    updateProfile,
    refreshUser,
    completeOnboarding,
    applyUser,
    isAuthenticated: Boolean(user),
  }), [
    user,
    loading,
    login,
    register,
    logout,
    updateProfile,
    refreshUser,
    completeOnboarding,
    applyUser,
  ]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }

  return context;
}
