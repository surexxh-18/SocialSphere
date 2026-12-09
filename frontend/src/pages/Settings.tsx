import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import {
  AlertTriangle,
  BellRing,
  Check,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  LoaderCircle,
  LockKeyhole,
  LogOut,
  Moon,
  Network,
  RotateCw,
  ShieldCheck,
  Sun,
  UserRound,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { Avatar } from '../components/common/Avatar';
import { MeshlyLogoMark } from '../components/common/MeshlyLogo';
import { SettingsSkeleton } from '../components/common/Skeleton';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { api, ApiClientError } from '../services/api';
import { connectSocket } from '../services/socket';
import type { NetworkInfoResponse } from '../types';

const COLOR_OPTIONS = ['#197278', '#283d3b', '#3d5b59', '#c44536', '#772e25', '#9e3a2e'];
const APP_VERSION = '1.0.0';

function SettingsCard({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-cc-darkBorder dark:bg-cc-darkPanel sm:p-6">
      <div className="mb-5 flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#197278]/12 text-[#197278] dark:text-[#54b9af]">
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h2 className="text-base font-bold text-gray-900 dark:text-white">{title}</h2>
          {description && (
            <p className="mt-1 text-xs leading-relaxed text-gray-500 dark:text-[#A7B5B3]">
              {description}
            </p>
          )}
        </div>
      </div>
      {children}
    </section>
  );
}

function formatAccountDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Unavailable';
  return date.toLocaleDateString([], { year: 'numeric', month: 'long', day: 'numeric' });
}

export function Settings() {
  const { user, loading, membership, socketConnected, serverReachable, refreshMe, logout } =
    useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [avatarColor, setAvatarColor] = useState(user?.avatarColor ?? '#197278');
  const [editingProfile, setEditingProfile] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [networkInfo, setNetworkInfo] = useState<NetworkInfoResponse | null>(null);
  const [networkLoading, setNetworkLoading] = useState(true);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [reconnecting, setReconnecting] = useState(false);

  useEffect(() => {
    if (!user) return;
    setDisplayName(user.displayName);
    setAvatarColor(user.avatarColor);
  }, [user?.displayName, user?.avatarColor]);

  const refreshNetworkInfo = useCallback(async () => {
    setNetworkLoading(true);
    setNetworkError(null);
    try {
      const response = await api.networkInfo();
      setNetworkInfo(response);
    } catch (err) {
      setNetworkInfo(null);
      setNetworkError(
        err instanceof ApiClientError ? err.message : 'Unable to retrieve host network details.'
      );
    } finally {
      setNetworkLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshNetworkInfo();
  }, [refreshNetworkInfo]);

  const hasProfileChanges =
    Boolean(user) &&
    (displayName.trim() !== user?.displayName || avatarColor !== user?.avatarColor);
  const lanAddressStatus = networkLoading
    ? 'Checking'
    : networkError
      ? 'Unavailable'
      : networkInfo?.urls.length
        ? `${networkInfo.urls.length} found`
        : 'None detected';

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);
    const trimmedDisplayName = displayName.trim();
    if (trimmedDisplayName.length < 2 || trimmedDisplayName.length > 40) {
      setError('Display name must be between 2 and 40 characters.');
      return;
    }
    setSavingProfile(true);

    try {
      await api.updateProfile({
        displayName: trimmedDisplayName,
        avatarColor,
      });
      await refreshMe();
      setMessage('Profile updated.');
      setEditingProfile(false);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to save profile changes.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);
    if (newPassword !== confirmPassword) {
      setError('The new passwords do not match.');
      return;
    }
    setSavingPassword(true);

    try {
      await api.updateProfile({
        currentPassword,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setMessage('Password updated successfully.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to update your password.');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleCancelProfile = () => {
    setDisplayName(user?.displayName ?? '');
    setAvatarColor(user?.avatarColor ?? '#197278');
    setEditingProfile(false);
    setError(null);
    setMessage(null);
  };

  const handleReconnect = async () => {
    setReconnecting(true);
    setNetworkError(null);
    connectSocket();
    try {
      await Promise.all([refreshNetworkInfo(), refreshMe()]);
    } finally {
      setReconnecting(false);
    }
  };

  const handleLogout = async () => {
    if (!window.confirm('Log out of Meshly on this device?')) return;
    setLoggingOut(true);
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 animate-fade-in sm:py-8">
        {message && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3.5 text-sm text-emerald-700 dark:text-emerald-300"
          >
            <Check className="h-4 w-4 shrink-0" />
            {message}
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-sm text-red-600 dark:text-red-400"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              aria-label="Dismiss error"
              className="shrink-0 rounded-full p-1 transition hover:bg-red-500/10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {loading || !user ? (
          <SettingsSkeleton />
        ) : (
          <>
            <header className="relative overflow-hidden rounded-3xl border border-gray-200 bg-white p-5 shadow-lg dark:border-cc-darkBorder dark:bg-cc-darkPanel sm:p-7">
              <div
                aria-hidden="true"
                className="absolute -right-20 -top-24 h-64 w-64 rounded-full bg-[#197278]/20 blur-3xl"
              />
              <div className="relative flex items-center gap-3.5">
                <MeshlyLogoMark className="h-11 w-11 shrink-0" />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#197278] dark:text-[#54b9af]">
                    Meshly
                  </p>
                  <h1 className="mt-1 text-2xl font-bold tracking-tight text-gray-900 dark:text-white sm:text-3xl">
                    Settings
                  </h1>
                  <p className="mt-1 text-sm text-gray-500 dark:text-[#A7B5B3]">
                    Manage your account and app preferences.
                  </p>
                </div>
              </div>
            </header>

            <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-3">
              <div className="space-y-5 lg:col-span-2">
                <SettingsCard
                  icon={UserRound}
                  title="Profile"
                  description="Update how your name and avatar appear to your circle."
                >
                  <div className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-gray-200 bg-gray-50 p-4 dark:border-cc-darkBorder dark:bg-[#0c1211]">
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar name={user.displayName} color={user.avatarColor} size="lg" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-gray-900 dark:text-white">
                          {user.displayName}
                        </p>
                        <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                          @{user.username}
                        </p>
                      </div>
                    </div>
                    {!editingProfile && (
                      <button
                        type="button"
                        onClick={() => {
                          setMessage(null);
                          setError(null);
                          setEditingProfile(true);
                        }}
                        className="inline-flex min-h-10 items-center justify-center rounded-xl border border-[#197278]/30 bg-[#197278]/10 px-4 py-2 text-sm font-semibold text-[#197278] transition hover:bg-[#197278]/20 dark:text-[#54b9af]"
                      >
                        Edit profile
                      </button>
                    )}
                  </div>

                  {editingProfile ? (
                    <form onSubmit={handleSaveProfile} className="space-y-5">
                      <div>
                        <label
                          htmlFor="settings-display-name"
                          className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400"
                        >
                          Display name
                        </label>
                        <input
                          id="settings-display-name"
                          type="text"
                          required
                          minLength={2}
                          maxLength={40}
                          autoComplete="name"
                          value={displayName}
                          onChange={(event) => setDisplayName(event.target.value)}
                          className="h-11 w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 text-sm text-gray-900 outline-none transition focus:border-[#268D88] focus:ring-2 focus:ring-[#268D88]/15 dark:border-cc-darkBorder dark:bg-[#0c1211] dark:text-white"
                        />
                        <p className="mt-1.5 text-[11px] text-gray-500 dark:text-gray-400">
                          Use 2–40 characters.
                        </p>
                      </div>

                      <fieldset>
                        <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                          Avatar color
                        </legend>
                        <div className="flex flex-wrap gap-3">
                          {COLOR_OPTIONS.map((color) => (
                            <button
                              key={color}
                              type="button"
                              onClick={() => setAvatarColor(color)}
                              aria-label={`Select avatar color ${color}`}
                              aria-pressed={avatarColor === color}
                              className={`h-9 w-9 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#268D88] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-cc-darkPanel ${
                                avatarColor === color
                                  ? 'scale-110 ring-2 ring-[#268D88] ring-offset-2 ring-offset-white dark:ring-offset-cc-darkPanel'
                                  : 'hover:scale-105'
                              }`}
                              style={{ backgroundColor: color }}
                            />
                          ))}
                        </div>
                      </fieldset>

                      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                        <button
                          type="button"
                          onClick={handleCancelProfile}
                          disabled={savingProfile}
                          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-600 transition hover:bg-gray-50 disabled:opacity-50 dark:border-cc-darkBorder dark:text-gray-300 dark:hover:bg-cc-darkElevated"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={savingProfile || !hasProfileChanges}
                          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#197278] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#268D88] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {savingProfile && <LoaderCircle className="h-4 w-4 animate-spin" />}
                          {savingProfile ? 'Saving…' : 'Save changes'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-gray-200 p-3.5 dark:border-cc-darkBorder">
                        <dt className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                          Display name
                        </dt>
                        <dd className="mt-1 truncate text-sm font-semibold text-gray-900 dark:text-white">
                          {user.displayName}
                        </dd>
                      </div>
                      <div className="rounded-xl border border-gray-200 p-3.5 dark:border-cc-darkBorder">
                        <dt className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                          Username
                        </dt>
                        <dd className="mt-1 truncate text-sm font-semibold text-gray-900 dark:text-white">
                          @{user.username}
                        </dd>
                      </div>
                    </dl>
                  )}
                </SettingsCard>

                <SettingsCard
                  icon={KeyRound}
                  title="Change password"
                  description="Confirm your current password before choosing a new one."
                >
                  <form onSubmit={handleChangePassword} className="space-y-4">
                    {[
                      {
                        id: 'settings-current-password',
                        label: 'Current password',
                        value: currentPassword,
                        setValue: setCurrentPassword,
                        visible: showCurrentPassword,
                        setVisible: setShowCurrentPassword,
                        autoComplete: 'current-password',
                      },
                      {
                        id: 'settings-new-password',
                        label: 'New password',
                        value: newPassword,
                        setValue: setNewPassword,
                        visible: showNewPassword,
                        setVisible: setShowNewPassword,
                        autoComplete: 'new-password',
                      },
                      {
                        id: 'settings-confirm-password',
                        label: 'Confirm new password',
                        value: confirmPassword,
                        setValue: setConfirmPassword,
                        visible: showConfirmPassword,
                        setVisible: setShowConfirmPassword,
                        autoComplete: 'new-password',
                      },
                    ].map((field) => (
                      <div key={field.id}>
                        <label
                          htmlFor={field.id}
                          className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400"
                        >
                          {field.label}
                        </label>
                        <div className="relative">
                          <input
                            id={field.id}
                            type={field.visible ? 'text' : 'password'}
                            required
                            minLength={field.id === 'settings-current-password' ? undefined : 8}
                            maxLength={field.id === 'settings-current-password' ? undefined : 100}
                            autoComplete={field.autoComplete}
                            value={field.value}
                            onChange={(event) => field.setValue(event.target.value)}
                            className="h-11 w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 pr-12 text-sm text-gray-900 outline-none transition focus:border-[#268D88] focus:ring-2 focus:ring-[#268D88]/15 dark:border-cc-darkBorder dark:bg-[#0c1211] dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={() => field.setVisible((visible) => !visible)}
                            aria-label={`${field.visible ? 'Hide' : 'Show'} ${field.label.toLowerCase()}`}
                            className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-gray-500 transition hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-cc-darkElevated"
                          >
                            {field.visible ? (
                              <EyeOff className="h-4 w-4" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    ))}
                    <div className="flex justify-end pt-1">
                      <button
                        type="submit"
                        disabled={
                          savingPassword ||
                          !currentPassword ||
                          !newPassword ||
                          !confirmPassword
                        }
                        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#197278] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#268D88] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                      >
                        {savingPassword && <LoaderCircle className="h-4 w-4 animate-spin" />}
                        {savingPassword ? 'Updating…' : 'Update password'}
                      </button>
                    </div>
                  </form>
                </SettingsCard>

                <SettingsCard
                  icon={ShieldCheck}
                  title="Privacy & security"
                  description="How Meshly protects account and message data."
                >
                  <div className="space-y-3">
                    <div className="rounded-xl border border-[#197278]/25 bg-[#197278]/8 p-4">
                      <p className="text-sm font-semibold text-gray-900 dark:text-white">
                        Message encryption at rest
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-gray-600 dark:text-gray-300">
                        Message content is encrypted in SQLite using AES-256-GCM. This protects
                        stored data; it is not end-to-end encryption, and the host server can read
                        message content while processing it.
                      </p>
                    </div>
                    <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/10 p-4 text-amber-800 dark:text-amber-200">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <p className="text-xs leading-relaxed">
                        LAN communication uses HTTP and WebSocket by default. Meshly does not
                        encrypt passwords or messages in transit; use a trusted Wi-Fi network or
                        hotspot.
                      </p>
                    </div>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Account access uses a server-managed session cookie and CSRF protection.
                      Session details and account privacy toggles are not exposed in this app.
                    </p>
                  </div>
                </SettingsCard>
              </div>

              <aside className="space-y-5">
                <SettingsCard
                  icon={theme === 'dark' ? Moon : Sun}
                  title="Appearance"
                  description="This preference is saved in this browser."
                >
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3.5 dark:border-cc-darkBorder dark:bg-[#0c1211]">
                    <div>
                      <p className="text-sm font-semibold text-gray-900 dark:text-white">
                        {theme === 'dark' ? 'Dark theme' : 'Light theme'}
                      </p>
                      <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                        Change the Meshly interface theme.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={theme === 'dark'}
                      aria-label="Use dark theme"
                      onClick={toggleTheme}
                      className={`relative h-7 w-12 shrink-0 rounded-full transition ${
                        theme === 'dark' ? 'bg-[#197278]' : 'bg-gray-300'
                      }`}
                    >
                      <span
                        className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                          theme === 'dark' ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                </SettingsCard>

                <SettingsCard
                  icon={Network}
                  title="Connectivity"
                  description="Local Wi-Fi or mobile-hotspot host status."
                >
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 gap-2">
                      <div className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 p-3 dark:border-cc-darkBorder">
                        <span className="text-xs font-medium text-gray-600 dark:text-gray-300">
                          LAN addresses
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                          <span
                            className={`h-2 w-2 rounded-full ${
                              networkLoading
                                ? 'bg-amber-400'
                                : networkInfo?.urls.length && !networkError
                                  ? 'bg-emerald-400'
                                  : networkError
                                    ? 'bg-red-400'
                                    : 'bg-amber-400'
                            }`}
                          />
                          {lanAddressStatus}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 p-3 dark:border-cc-darkBorder">
                        <span className="text-xs font-medium text-gray-600 dark:text-gray-300">
                          Real-time messaging
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                          {socketConnected ? (
                            <Wifi className="h-3.5 w-3.5 text-emerald-500" />
                          ) : (
                            <WifiOff className="h-3.5 w-3.5 text-amber-500" />
                          )}
                          {socketConnected
                            ? 'Connected'
                            : serverReachable
                              ? 'Reconnecting'
                              : 'Unavailable'}
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-gray-200 bg-gray-50 p-3.5 dark:border-cc-darkBorder dark:bg-[#0c1211]">
                      <p className="text-xs font-semibold text-gray-900 dark:text-white">
                        Local network
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-gray-500 dark:text-gray-400">
                        The host API reports non-internal IPv4 addresses and the server port, but
                        does not identify network adapters. Meshly cannot distinguish Wi-Fi from a
                        mobile hotspot here.
                      </p>
                      {networkInfo && (
                        <div className="mt-3 space-y-2 text-xs text-gray-600 dark:text-gray-300">
                          <p>
                            Host port: <strong>{networkInfo.port}</strong>
                          </p>
                          {networkInfo.hostnames.length > 0 && (
                            <p className="break-words">
                              Host names: <strong>{networkInfo.hostnames.join(', ')}</strong>
                            </p>
                          )}
                          {networkInfo.urls.length > 0 && (
                            <div className="space-y-1.5">
                              <p className="font-medium">LAN connection addresses</p>
                              {networkInfo.urls.map((url) => (
                                <code
                                  key={url}
                                  className="block break-all rounded-lg bg-white px-2.5 py-2 font-mono text-[11px] dark:bg-cc-darkElevated"
                                >
                                  {url}
                                </code>
                              ))}
                            </div>
                          )}
                          {networkInfo.urls.length === 0 && (
                            <p>
                              No non-internal IPv4 addresses are currently reported. Connect the
                              host to Wi-Fi or enable its hotspot, then retry.
                            </p>
                          )}
                        </div>
                      )}
                      {networkError && (
                        <p role="status" className="mt-2 text-xs text-red-600 dark:text-red-300">
                          {networkError}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={handleReconnect}
                      disabled={reconnecting || networkLoading}
                      className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#197278]/30 bg-[#197278]/10 px-4 py-2.5 text-sm font-semibold text-[#197278] transition hover:bg-[#197278]/20 disabled:cursor-wait disabled:opacity-50 dark:text-[#54b9af]"
                    >
                      {reconnecting ? (
                        <LoaderCircle className="h-4 w-4 animate-spin" />
                      ) : (
                        <RotateCw className="h-4 w-4" />
                      )}
                      {reconnecting ? 'Checking connection…' : 'Retry connection'}
                    </button>
                    <p className="text-[11px] leading-relaxed text-gray-500 dark:text-gray-400">
                      Socket.IO reconnects automatically; retry requests host network details and
                      prompts the existing socket to reconnect.
                    </p>
                  </div>
                </SettingsCard>

                <SettingsCard
                  icon={BellRing}
                  title="Notifications"
                  description="No notification preferences are configured in this version."
                >
                  <div className="flex items-start gap-2.5 rounded-xl border border-gray-200 bg-gray-50 p-3.5 dark:border-cc-darkBorder dark:bg-[#0c1211]">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#268D88]" />
                    <p className="text-xs leading-relaxed text-gray-600 dark:text-gray-300">
                      There are no working message, invitation, or sound toggles to display.
                      Messages continue to arrive in Chats while the live connection is active.
                    </p>
                  </div>
                </SettingsCard>

                <SettingsCard
                  icon={Info}
                  title="About Meshly"
                  description="Private messaging for your local circle."
                >
                  <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3.5 dark:border-cc-darkBorder dark:bg-[#0c1211]">
                    <MeshlyLogoMark className="h-10 w-10 shrink-0" />
                    <div>
                      <p className="text-sm font-bold text-gray-900 dark:text-white">Meshly</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        Bring what matters together.
                      </p>
                    </div>
                  </div>
                  <dl className="mt-3 space-y-2 text-xs">
                    <div className="flex justify-between gap-3">
                      <dt className="text-gray-500 dark:text-gray-400">Version</dt>
                      <dd className="font-semibold text-gray-800 dark:text-gray-200">
                        {APP_VERSION}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-gray-500 dark:text-gray-400">Account created</dt>
                      <dd className="text-right font-medium text-gray-800 dark:text-gray-200">
                        {formatAccountDate(user.createdAt)}
                      </dd>
                    </div>
                  </dl>
                </SettingsCard>

                <SettingsCard
                  icon={LockKeyhole}
                  title="Account"
                  description="Account and circle information."
                >
                  <dl className="space-y-3 text-xs">
                    <div className="flex justify-between gap-3">
                      <dt className="text-gray-500 dark:text-gray-400">Username</dt>
                      <dd className="truncate font-semibold text-gray-800 dark:text-gray-200">
                        @{user.username}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-gray-500 dark:text-gray-400">Account role</dt>
                      <dd className="font-semibold text-gray-800 dark:text-gray-200">
                        {user.role === 'HOST_ADMIN' ? 'Host administrator' : 'User'}
                      </dd>
                    </div>
                    {membership && (
                      <div className="flex justify-between gap-3">
                        <dt className="text-gray-500 dark:text-gray-400">Circle role</dt>
                        <dd className="font-semibold text-gray-800 dark:text-gray-200">
                          {membership.role === 'ADMIN' ? 'Circle admin' : 'Member'}
                        </dd>
                      </div>
                    )}
                  </dl>
                  <button
                    type="button"
                    onClick={handleLogout}
                    disabled={loggingOut}
                    className="mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-red-500/25 bg-red-500/10 px-4 py-2.5 text-sm font-semibold text-red-600 transition hover:bg-red-500/20 disabled:cursor-wait disabled:opacity-50 dark:text-red-300"
                  >
                    {loggingOut ? (
                      <LoaderCircle className="h-4 w-4 animate-spin" />
                    ) : (
                      <LogOut className="h-4 w-4" />
                    )}
                    {loggingOut ? 'Logging out…' : 'Log out'}
                  </button>
                </SettingsCard>
              </aside>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}

