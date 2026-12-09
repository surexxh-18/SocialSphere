import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, setCsrfToken } from '../services/api';
import { connectSocket, disconnectSocket } from '../services/socket';
import type { AuthMeResponse, UserDTO } from '../types';

interface AuthContextValue {
  user: UserDTO | null;
  membership: AuthMeResponse['membership'];
  pendingRequest: AuthMeResponse['pendingRequest'];
  setupInitialized: boolean | null;
  loading: boolean;
  socketConnected: boolean;
  serverReachable: boolean;
  refreshMe: () => Promise<void>;
  setSessionFromAuth: (user: UserDTO, csrfToken: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserDTO | null>(null);
  const [membership, setMembership] = useState<AuthMeResponse['membership']>(null);
  const [pendingRequest, setPendingRequest] = useState<AuthMeResponse['pendingRequest']>(null);
  const [setupInitialized, setSetupInitialized] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [socketConnected, setSocketConnected] = useState(false);
  const [serverReachable, setServerReachable] = useState(true);

  const refreshMe = useCallback(async () => {
    try {
      const [meRes, statusRes] = await Promise.all([
        api.me().catch(() => null),
        api.setupStatus().catch(() => null),
      ]);

      if (statusRes) {
        setSetupInitialized(statusRes.initialized);
        setServerReachable(true);
      }

      if (meRes) {
        setUser(meRes.user);
        setCsrfToken(meRes.csrfToken);
        setMembership(meRes.membership);
        setPendingRequest(meRes.pendingRequest);
        setServerReachable(true);
      } else {
        setUser(null);
        setCsrfToken(null);
        setMembership(null);
        setPendingRequest(null);
      }
    } catch {
      setServerReachable(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  useEffect(() => {
    if (!user) {
      disconnectSocket();
      setSocketConnected(false);
      return;
    }

    const socket = connectSocket();

    const onConnect = () => {
      setSocketConnected(true);
      setServerReachable(true);
    };
    const onDisconnect = () => {
      setSocketConnected(false);
    };
    const onConnectError = () => {
      setSocketConnected(false);
    };
    const onMembershipUpdated = () => {
      refreshMe();
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    socket.on('circle:membership_updated', onMembershipUpdated);

    if (socket.connected) {
      setSocketConnected(true);
    }

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
      socket.off('circle:membership_updated', onMembershipUpdated);
    };
  }, [user?.id, refreshMe]);

  const setSessionFromAuth = useCallback(
    async (nextUser: UserDTO, csrfToken: string) => {
      setUser(nextUser);
      setCsrfToken(csrfToken);
      await refreshMe();
    },
    [refreshMe]
  );

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // Clear local state even if server already invalidated session
    } finally {
      disconnectSocket();
      setSocketConnected(false);
      setUser(null);
      setCsrfToken(null);
      setMembership(null);
      setPendingRequest(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        membership,
        pendingRequest,
        setupInitialized,
        loading,
        socketConnected,
        serverReachable,
        refreshMe,
        setSessionFromAuth,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

