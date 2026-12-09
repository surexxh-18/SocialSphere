import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { DashboardSkeleton } from './components/common/Skeleton';
import { SplashScreen } from './components/common/SplashScreen';
import { Approval } from './pages/Approval';
import { Chat } from './pages/Chat';
import { CreateCircle } from './pages/CreateCircle';
import { Dashboard } from './pages/Dashboard';
import { JoinCircle } from './pages/JoinCircle';
import { Login } from './pages/Login';
import { Members } from './pages/Members';
import { Register } from './pages/Register';
import { Settings } from './pages/Settings';
import { Welcome } from './pages/Welcome';

function FullScreenLoader() {
  return (
    <div className="min-h-screen bg-cc-lightBg dark:bg-cc-darkBg">
      <div className="h-14 px-4 sm:px-6 bg-white dark:bg-cc-darkPanel border-b border-gray-200 dark:border-cc-darkBorder flex items-center justify-between">
        <div className="flex items-center gap-6">
          <div className="cc-skeleton w-9 h-9 rounded-xl" />
          <div className="hidden md:flex gap-4">
            <div className="cc-skeleton w-16 h-3 rounded-full" />
            <div className="cc-skeleton w-16 h-3 rounded-full" />
            <div className="cc-skeleton w-16 h-3 rounded-full" />
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="cc-skeleton w-16 h-7 rounded-full" />
          <div className="cc-skeleton w-9 h-9 rounded-full" />
        </div>
      </div>
      <div className="max-w-5xl mx-auto px-4 py-6">
        <DashboardSkeleton />
      </div>
    </div>
  );
}

function RequireAuth({ children }: { children: React.ReactElement }) {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function RequireCircleMember({ children }: { children: React.ReactElement }) {
  const { user, membership, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (!user) return <Navigate to="/login" replace />;
  if (!membership) return <Navigate to="/dashboard" replace />;
  return children;
}

function RequireCircleAdmin({ children }: { children: React.ReactElement }) {
  const { user, membership, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (!user) return <Navigate to="/login" replace />;
  if (!membership || membership.role !== 'ADMIN') return <Navigate to="/dashboard" replace />;
  return children;
}

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <SplashScreen />
          <Routes>
            <Route path="/" element={<Welcome />} />
            <Route path="/register" element={<Register />} />
            <Route path="/login" element={<Login />} />
            <Route
              path="/dashboard"
              element={
                <RequireAuth>
                  <Dashboard />
                </RequireAuth>
              }
            />
            <Route
              path="/create-circle"
              element={
                <RequireAuth>
                  <CreateCircle />
                </RequireAuth>
              }
            />
            <Route
              path="/join-circle"
              element={
                <RequireAuth>
                  <JoinCircle />
                </RequireAuth>
              }
            />
            <Route
              path="/approvals"
              element={
                <RequireCircleAdmin>
                  <Approval />
                </RequireCircleAdmin>
              }
            />
            <Route
              path="/chat"
              element={
                <RequireCircleMember>
                  <Chat />
                </RequireCircleMember>
              }
            />
            <Route
              path="/chat/:conversationId"
              element={
                <RequireCircleMember>
                  <Chat />
                </RequireCircleMember>
              }
            />
            <Route
              path="/members"
              element={
                <RequireCircleMember>
                  <Members />
                </RequireCircleMember>
              }
            />
            <Route
              path="/settings"
              element={
                <RequireAuth>
                  <Settings />
                </RequireAuth>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
