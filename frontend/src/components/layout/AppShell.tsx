import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  LogOut,
  MessageCircle,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { Avatar } from '../common/Avatar';
import { MeshlyLogoMark } from '../common/MeshlyLogo';

export function AppShell({
  children,
  hideMobileNav = false,
}: {
  children: React.ReactNode;
  hideMobileNav?: boolean;
}) {
  const { user, membership, socketConnected, serverReachable, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navItems = [
    { to: '/dashboard', label: 'Home', icon: LayoutDashboard },
    { to: '/chat', label: 'Chats', icon: MessageCircle },
    { to: '/members', label: 'Members', icon: Users },
    { to: '/approvals', label: 'Approvals', icon: ShieldCheck },
    { to: '/settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-gray-100 dark:bg-cc-darkBg text-gray-900 dark:text-gray-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 h-14 bg-white dark:bg-cc-darkPanel border-b border-gray-200 dark:border-cc-darkBorder px-3 sm:px-5 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-3">
          <Link
            to="/dashboard"
            aria-label="Meshly home"
            className="flex items-center gap-2 font-bold text-lg tracking-tight"
          >
            <MeshlyLogoMark className="w-9 h-9" />
            <span className="hidden sm:inline">Meshly</span>
          </Link>

          {/* Desktop nav */}
          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1 ml-4">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition ${
                    active
                      ? 'bg-cc-green/15 text-cc-green dark:text-cc-greenBright'
                      : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-cc-darkElevated'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {/* Connection status pill */}
          <div
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
              !serverReachable
                ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                : socketConnected
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-cc-greenBright'
                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
            }`}
            title={
              !serverReachable
                ? 'Host server unreachable'
                : socketConnected
                  ? 'Real-time LAN connection active'
                  : 'Reconnecting to server...'
            }
          >
            {serverReachable ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">
              {!serverReachable ? 'Offline' : socketConnected ? 'Live LAN' : 'Connecting...'}
            </span>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            className="p-2 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-cc-darkElevated transition"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {user && (
            <div className="flex items-center gap-2 pl-1 border-l border-gray-200 dark:border-cc-darkBorder">
              <Avatar name={user.displayName} color={user.avatarColor} isOnline={socketConnected} size="sm" />
              <span className="hidden lg:inline text-sm font-medium max-w-[120px] truncate">
                {user.displayName}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                title="Logout"
                className="p-2 rounded-lg text-gray-500 hover:text-red-500 hover:bg-red-500/10 transition"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Network unavailable banner */}
      {!serverReachable && (
        <div className="bg-red-600 text-white text-xs sm:text-sm py-2 px-4 text-center font-medium">
          Host server unreachable. Make sure you are connected to the same Wi-Fi or mobile hotspot and the host laptop server is running.
        </div>
      )}

      {/* Main Content */}
      <main
        className={`${
          hideMobileNav ? 'meshly-main-chat-open' : 'meshly-main-with-mobile-nav'
        } flex-1 flex min-h-0 flex-col lg:pb-0`}
      >
        {children}
      </main>

      {/* Mobile Bottom Nav */}
      {!hideMobileNav && (
        <nav aria-label="Primary navigation" className="meshly-mobile-nav lg:hidden">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = location.pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-current={active ? 'page' : undefined}
                className={`meshly-mobile-nav-item${active ? ' is-active' : ''}`}
              >
                <Icon className="w-5 h-5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      )}
    </div>
  );
}

