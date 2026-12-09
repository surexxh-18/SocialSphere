import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Ban,
  Check,
  Copy,
  MessageCircle,
  Search,
  ShieldCheck,
  ShieldOff,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { Avatar } from '../components/common/Avatar';
import { MeshlyLogoMark } from '../components/common/MeshlyLogo';
import { MembersSkeleton } from '../components/common/Skeleton';
import { useAuth } from '../context/AuthContext';
import { api, ApiClientError } from '../services/api';
import { getSocket } from '../services/socket';
import type { CircleDTO, CircleMemberDTO } from '../types';
import { copyToClipboard } from '../utils/clipboard';

function formatLastSeen(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  const elapsedMinutes = Math.floor((Date.now() - date.getTime()) / 60_000);
  if (elapsedMinutes < 1) return 'Last seen just now';
  if (elapsedMinutes < 60) return `Last seen ${elapsedMinutes}m ago`;
  const elapsedHours = Math.floor(elapsedMinutes / 60);
  if (elapsedHours < 24) return `Last seen ${elapsedHours}h ago`;
  if (elapsedHours < 48) return 'Last seen yesterday';
  return `Last seen ${date.toLocaleDateString([], { month: 'short', day: 'numeric' })}`;
}

export function Members() {
  const { user, membership } = useAuth();
  const navigate = useNavigate();

  const [members, setMembers] = useState<CircleMemberDTO[]>([]);
  const [circle, setCircle] = useState<CircleDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [inviteCopied, setInviteCopied] = useState(false);

  const isAdmin = membership?.role === 'ADMIN';

  const loadMembers = async () => {
    setLoading(true);
    setError(null);
    try {
      const [membersRes, circleRes] = await Promise.all([
        api.listMembers(isAdmin),
        api.currentCircle(),
      ]);
      setMembers(membersRes.members);
      setCircle(circleRes.circle);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to load circle members right now.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMembers();
    const socket = getSocket();
    if (!socket) return;

    const handlePresence = (data: { userId: string; isOnline: boolean; lastSeenAt: string }) => {
      setMembers((prev) =>
        prev.map((m) =>
          m.userId === data.userId
            ? { ...m, isOnline: data.isOnline, lastSeenAt: data.lastSeenAt }
            : m
        )
      );
    };
    const handleRefresh = () => loadMembers();

    socket.on('presence:update', handlePresence);
    socket.on('circle:member_joined', handleRefresh);
    socket.on('circle:member_removed', handleRefresh);

    return () => {
      socket.off('presence:update', handlePresence);
      socket.off('circle:member_joined', handleRefresh);
      socket.off('circle:member_removed', handleRefresh);
    };
  }, [isAdmin]);

  const handleStartDirectChat = async (targetUserId: string) => {
    try {
      const res = await api.getOrCreateDirectConversation(targetUserId);
      navigate(`/chat/${res.conversationId}`);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to open this direct conversation.'
      );
    }
  };

  const handleAction = async (targetUserId: string, action: 'remove' | 'block' | 'unblock') => {
    if (!isAdmin) return;
    if (action !== 'unblock') {
      const target = members.find((member) => member.userId === targetUserId);
      const name = target?.displayName ?? 'this member';
      const actionLabel = action === 'remove' ? 'remove' : 'block';
      if (!window.confirm(`Are you sure you want to ${actionLabel} ${name}?`)) return;
    }

    setBusyUserId(targetUserId);
    setError(null);
    try {
      if (action === 'remove') await api.removeMember(targetUserId);
      if (action === 'block') await api.blockMember(targetUserId);
      if (action === 'unblock') await api.unblockMember(targetUserId);
      await loadMembers();
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to update this member right now.'
      );
    } finally {
      setBusyUserId(null);
    }
  };

  const handleCopyInviteCode = async () => {
    if (!circle?.inviteCode) return;
    const copied = await copyToClipboard(circle.inviteCode);
    if (copied) {
      setInviteCopied(true);
      window.setTimeout(() => setInviteCopied(false), 2000);
    } else {
      setError('Could not copy the invitation code. Please select and copy it manually.');
    }
  };

  const activeMembers = members.filter((m) => m.status === 'ACTIVE');
  const inactiveMembers = members.filter((m) => m.status !== 'ACTIVE');
  const normalizedSearch = searchQuery.trim().toLocaleLowerCase();
  const matchesSearch = (member: CircleMemberDTO) =>
    !normalizedSearch ||
    member.username.toLocaleLowerCase().includes(normalizedSearch) ||
    member.displayName.toLocaleLowerCase().includes(normalizedSearch);
  const filteredActiveMembers = activeMembers.filter(matchesSearch);
  const filteredInactiveMembers = inactiveMembers.filter(matchesSearch);
  const maxMembers = circle?.maxMembers ?? 15;
  const onlineCount = activeMembers.filter((member) => member.isOnline).length;
  const availableSlots = Math.max(0, maxMembers - activeMembers.length);

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 animate-fade-in sm:py-8">
        {error && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-sm text-red-600 dark:text-red-400">
            <span>{error}</span>
            <div className="flex shrink-0 items-center gap-3">
              <button
                type="button"
                onClick={loadMembers}
                className="text-xs font-semibold underline"
              >
                Reload
              </button>
              <button
                type="button"
                onClick={() => setError(null)}
                aria-label="Dismiss error"
                className="rounded-full p-1 transition hover:bg-red-500/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <MembersSkeleton />
        ) : (
          <>
            <header className="relative overflow-hidden rounded-3xl border border-gray-200 bg-white p-5 shadow-lg dark:border-cc-darkBorder dark:bg-cc-darkPanel sm:p-7">
              <div
                aria-hidden="true"
                className="absolute -right-20 -top-24 h-64 w-64 rounded-full bg-[#197278]/20 blur-3xl"
              />
              <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3.5">
                  <MeshlyLogoMark className="h-11 w-11 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#197278] dark:text-[#54b9af]">
                      Meshly
                    </p>
                    <h1 className="mt-1 text-2xl font-bold tracking-tight text-gray-900 dark:text-white sm:text-3xl">
                      Members
                    </h1>
                    <p className="mt-1 text-sm text-gray-500 dark:text-[#A7B5B3]">
                      Your private circle, your people.
                    </p>
                  </div>
                </div>
                <div className="flex max-w-full items-center gap-2 self-start rounded-full border border-[#197278]/25 bg-[#197278]/10 px-3.5 py-2 text-sm font-medium text-gray-800 dark:text-white sm:self-center">
                  <Users className="h-4 w-4 shrink-0 text-[#268D88]" />
                  <span className="truncate">{circle?.name ?? membership?.circleName}</span>
                </div>
              </div>
            </header>

            <section
              aria-label="Circle member summary"
              className="overflow-hidden rounded-2xl border border-[#268D88]/30 bg-gradient-to-br from-[#197278] via-[#14595d] to-[#151C1B] p-5 text-white shadow-lg shadow-[#197278]/10 sm:p-6"
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-white/70">
                    Circle overview
                  </p>
                  <p className="mt-1 text-sm text-white/80">
                    Capacity includes the circle admin.
                  </p>
                </div>
                <span className="rounded-full border border-white/20 bg-black/10 px-3 py-1 text-xs font-semibold">
                  Maximum {maxMembers}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-white/15 bg-black/10 p-4">
                  <p className="text-xs text-white/70">Active members</p>
                  <p className="mt-1 text-2xl font-bold">
                    {activeMembers.length}
                    <span className="ml-1 text-sm font-medium text-white/70">/ {maxMembers}</span>
                  </p>
                </div>
                <div className="rounded-xl border border-white/15 bg-black/10 p-4">
                  <p className="text-xs text-white/70">Online now</p>
                  <p className="mt-1 flex items-center gap-2 text-2xl font-bold">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-300 shadow-[0_0_10px_rgba(110,231,183,0.7)]" />
                    {onlineCount}
                  </p>
                </div>
                <div className="rounded-xl border border-white/15 bg-black/10 p-4">
                  <p className="text-xs text-white/70">Available slots</p>
                  <p className="mt-1 text-2xl font-bold">{availableSlots}</p>
                </div>
              </div>
            </section>

            {isAdmin && circle?.inviteCode && (
              <section className="flex flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-5 dark:border-cc-darkBorder dark:bg-cc-darkPanel sm:flex-row sm:items-center sm:justify-between sm:p-6">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-[#A7B5B3]">
                    Circle invitation
                  </p>
                  <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
                    Share this code with people you want to invite. They can request access from
                    Join Circle.
                  </p>
                  <code className="mt-3 inline-block max-w-full break-all rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 font-mono text-lg font-bold tracking-wider text-gray-900 dark:border-cc-darkBorder dark:bg-[#0c1211] dark:text-white">
                    {circle.inviteCode}
                  </code>
                </div>
                <button
                  type="button"
                  onClick={handleCopyInviteCode}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#197278] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#268D88] active:scale-[0.98]"
                >
                  {inviteCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {inviteCopied ? 'Copied' : 'Copy invitation'}
                </button>
              </section>
            )}

            <section className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#197278] dark:text-[#54b9af]">
                    Your circle
                  </p>
                  <h2 className="mt-1 text-xl font-bold text-gray-900 dark:text-white">
                    Active members
                    <span className="ml-2 text-sm font-medium text-gray-500 dark:text-gray-400">
                      {activeMembers.length} / {maxMembers}
                    </span>
                  </h2>
                </div>
                <label className="flex h-11 w-full items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 text-gray-400 shadow-sm transition focus-within:border-[#268D88] focus-within:ring-2 focus-within:ring-[#268D88]/15 dark:border-cc-darkBorder dark:bg-[#151C1B] sm:max-w-sm">
                  <Search className="h-4 w-4 shrink-0" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder="Search name or username"
                    aria-label="Search members by name or username"
                    className="min-w-0 flex-1 bg-transparent text-sm text-gray-900 outline-none placeholder:text-gray-400 dark:text-white dark:placeholder:text-gray-500"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear member search"
                      className="rounded-full p-1 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-cc-darkElevated dark:hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {filteredActiveMembers.length === 0 ? (
                  <div className="col-span-full rounded-2xl border border-dashed border-gray-300 bg-white px-5 py-10 text-center dark:border-cc-darkBorder dark:bg-cc-darkPanel">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#197278]/10 text-[#197278] dark:text-[#54b9af]">
                      <Users className="h-5 w-5" />
                    </div>
                    <h3 className="mt-3 font-semibold text-gray-900 dark:text-white">
                      {normalizedSearch ? 'No members found' : 'No active members'}
                    </h3>
                    <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                      {normalizedSearch
                        ? 'Try searching by another display name or username.'
                        : 'Active circle members will appear here.'}
                    </p>
                  </div>
                ) : (
                  filteredActiveMembers.map((member) => {
                    const isMe = member.userId === user?.id;
                    const lastSeen = !member.isOnline ? formatLastSeen(member.lastSeenAt) : null;
                    return (
                      <article
                        key={member.id}
                        className="group min-w-0 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-[#268D88]/60 hover:shadow-lg dark:border-cc-darkBorder dark:bg-[#151C1B] sm:p-5"
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          <Avatar
                            name={member.displayName}
                            color={member.avatarColor}
                            isOnline={member.isOnline}
                            size="lg"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h3 className="max-w-full truncate text-sm font-bold text-gray-900 dark:text-white">
                                {member.displayName}
                              </h3>
                              {isMe && (
                                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-600 dark:bg-cc-darkElevated dark:text-gray-300">
                                  You
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 truncate text-xs text-gray-500 dark:text-[#A7B5B3]">
                              @{member.username}
                            </p>
                          </div>
                          <span
                            className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[10px] font-semibold ${
                              member.role === 'ADMIN'
                                ? 'bg-[#197278]/15 text-[#197278] dark:text-[#54b9af]'
                                : 'bg-gray-100 text-gray-600 dark:bg-cc-darkElevated dark:text-gray-300'
                            }`}
                          >
                            {member.role === 'ADMIN' ? (
                              <ShieldCheck className="h-3 w-3" />
                            ) : (
                              <Users className="h-3 w-3" />
                            )}
                            {member.role === 'ADMIN' ? 'Admin' : 'Member'}
                          </span>
                        </div>

                        <div className="mt-4 flex min-h-5 items-center gap-2 text-xs">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${
                              member.isOnline ? 'bg-emerald-400' : 'bg-gray-400'
                            }`}
                          />
                          <span
                            className={
                              member.isOnline
                                ? 'font-medium text-emerald-600 dark:text-emerald-300'
                                : 'text-gray-500 dark:text-gray-400'
                            }
                          >
                            {member.isOnline ? 'Online now' : lastSeen ?? 'Offline'}
                          </span>
                        </div>

                        {!isMe && (
                          <div className="mt-4 flex flex-wrap gap-2 border-t border-gray-100 pt-4 dark:border-cc-darkBorder">
                            <button
                              type="button"
                              onClick={() => handleStartDirectChat(member.userId)}
                              className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#197278]/10 px-3 py-2 text-xs font-semibold text-[#197278] transition hover:bg-[#197278]/20 dark:text-[#54b9af]"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              Message
                            </button>
                            {isAdmin && (
                              <>
                                <button
                                  type="button"
                                  disabled={busyUserId === member.userId}
                                  onClick={() => handleAction(member.userId, 'remove')}
                                  className="inline-flex min-h-10 items-center justify-center gap-1 rounded-xl bg-gray-100 px-3 py-2 text-xs font-semibold text-gray-600 transition hover:bg-gray-200 disabled:cursor-wait disabled:opacity-50 dark:bg-cc-darkElevated dark:text-gray-300 dark:hover:bg-gray-700"
                                >
                                  <UserMinus className="h-3.5 w-3.5" />
                                  Remove
                                </button>
                                <button
                                  type="button"
                                  disabled={busyUserId === member.userId}
                                  onClick={() => handleAction(member.userId, 'block')}
                                  className="inline-flex min-h-10 items-center justify-center gap-1 rounded-xl bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-500/20 disabled:cursor-wait disabled:opacity-50 dark:text-red-400"
                                >
                                  <Ban className="h-3.5 w-3.5" />
                                  Block
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })
                )}
              </div>
            </section>

            {isAdmin && filteredInactiveMembers.length > 0 && (
              <section className="space-y-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#197278] dark:text-[#54b9af]">
                    Admin tools
                  </p>
                  <h2 className="mt-1 text-lg font-bold text-gray-900 dark:text-white">
                    Removed &amp; blocked
                  </h2>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {filteredInactiveMembers.map((member) => (
                    <article
                      key={member.id}
                      className="flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white p-4 dark:border-cc-darkBorder dark:bg-cc-darkPanel"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar
                          name={member.displayName}
                          color={member.avatarColor}
                          size="md"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">
                            {member.displayName}
                          </p>
                          <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                            @{member.username} · {member.status.toLowerCase()}
                          </p>
                        </div>
                      </div>
                      {member.status === 'BLOCKED' && (
                        <button
                          type="button"
                          disabled={busyUserId === member.userId}
                          onClick={() => handleAction(member.userId, 'unblock')}
                          className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-gray-100 px-3 text-xs font-semibold text-gray-700 transition hover:bg-gray-200 disabled:cursor-wait disabled:opacity-50 dark:bg-cc-darkElevated dark:text-gray-200 dark:hover:bg-gray-700"
                        >
                          <ShieldOff className="h-3.5 w-3.5" />
                          Unblock
                        </button>
                      )}
                    </article>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}

