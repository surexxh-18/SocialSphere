import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowUpRight,
  Bell,
  Check,
  ChevronRight,
  Clock,
  Copy,
  KeyRound,
  MessageCircle,
  QrCode,
  RefreshCw,
  Settings,
  ShieldCheck,
  Smartphone,
  Users,
  Wifi,
} from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { Avatar } from '../components/common/Avatar';
import { MeshlyLogoMark } from '../components/common/MeshlyLogo';
import { DashboardSkeleton } from '../components/common/Skeleton';
import { useAuth } from '../context/AuthContext';
import { api, ApiClientError } from '../services/api';
import { getSocket } from '../services/socket';
import type {
  CircleDTO,
  CircleMemberDTO,
  ConversationDTO,
  MessageDTO,
  NetworkInfoResponse,
} from '../types';
import { copyToClipboard } from '../utils/clipboard';

function getConversationTitle(
  conversation: ConversationDTO,
  userId: string | undefined,
  circleName: string | undefined
) {
  if (conversation.type === 'GROUP') {
    return conversation.title || circleName || 'Circle Group Chat';
  }
  return (
    conversation.participants.find((participant) => participant.userId !== userId)
      ?.displayName ?? 'Direct Chat'
  );
}

function getConversationColor(conversation: ConversationDTO, userId: string | undefined) {
  if (conversation.type === 'GROUP') return '#197278';
  return (
    conversation.participants.find((participant) => participant.userId !== userId)
      ?.avatarColor ?? '#197278'
  );
}

function getConversationOnline(conversation: ConversationDTO, userId: string | undefined) {
  if (conversation.type === 'GROUP') return undefined;
  return (
    conversation.participants.find((participant) => participant.userId !== userId)?.isOnline ??
    false
  );
}

function getMessagePreview(conversation: ConversationDTO, userId: string | undefined) {
  const message = conversation.lastMessage;
  if (!message) return 'Start a conversation';

  const prefix =
    conversation.type === 'GROUP'
      ? `${message.senderDisplayName}: `
      : message.senderId === userId
        ? 'You: '
        : '';
  if (message.isDeleted) return `${prefix}Message deleted`;
  if (message.messageType === 'STICKER') return `${prefix}Sticker`;
  if (message.attachment && !message.content) return `${prefix}Photo`;
  return `${prefix}${message.content}`;
}

function formatMessageTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function Dashboard() {
  const { user, membership, pendingRequest, refreshMe, socketConnected } = useAuth();

  const [circle, setCircle] = useState<CircleDTO | null>(null);
  const [members, setMembers] = useState<CircleMemberDTO[]>([]);
  const [conversations, setConversations] = useState<ConversationDTO[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [networkInfo, setNetworkInfo] = useState<NetworkInfoResponse | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [rotating, setRotating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadingData, setLoadingData] = useState(true);
  const showSkeleton = loadingData;

  const loadDashboard = async () => {
    setLoadingData(true);
    setError(null);
    try {
      const net = await api.networkInfo().catch(() => null);
      if (net) setNetworkInfo(net);

      if (membership) {
        const [circleRes, membersRes, conversationsRes] = await Promise.all([
          api.currentCircle(),
          api.listMembers(),
          api.listConversations(),
        ]);
        setCircle(circleRes.circle);
        setMembers(membersRes.members);
        setConversations(conversationsRes.conversations);

        if (membership.role === 'ADMIN') {
          const reqRes = await api.listJoinRequests();
          setPendingCount(reqRes.requests.filter((r) => r.status === 'PENDING').length);
        }
      } else {
        setCircle(null);
        setMembers([]);
        setConversations([]);
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      }
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [membership?.circleId, membership?.role]);

  useEffect(() => {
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
    const handleNewRequest = () => {
      setPendingCount((c) => c + 1);
    };
    const handleNewMessage = (message: MessageDTO) => {
      setConversations((prev) =>
        prev.map((conversation) =>
          conversation.id === message.conversationId
            ? { ...conversation, lastMessage: message, updatedAt: message.createdAt }
            : conversation
        )
      );
    };
    const handleMemberChange = () => {
      loadDashboard();
    };

    socket.on('presence:update', handlePresence);
    socket.on('circle:request_created', handleNewRequest);
    socket.on('message:new', handleNewMessage);
    socket.on('circle:member_joined', handleMemberChange);
    socket.on('circle:member_removed', handleMemberChange);

    return () => {
      socket.off('presence:update', handlePresence);
      socket.off('circle:request_created', handleNewRequest);
      socket.off('message:new', handleNewMessage);
      socket.off('circle:member_joined', handleMemberChange);
      socket.off('circle:member_removed', handleMemberChange);
    };
  }, [membership?.circleId]);

  const handleCopyCode = async () => {
    if (!circle?.inviteCode) return;
    const ok = await copyToClipboard(circle.inviteCode);
    if (ok) {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  const handleCopyUrl = async (url: string) => {
    const ok = await copyToClipboard(url);
    if (ok) {
      setCopiedUrl(url);
      setTimeout(() => setCopiedUrl(null), 2000);
    }
  };

  const handleRotateCode = async () => {
    setRotating(true);
    try {
      const res = await api.rotateInviteCode();
      setCircle((prev) => (prev ? { ...prev, inviteCode: res.inviteCode } : prev));
    } catch (err) {
      if (err instanceof ApiClientError) setError(err.message);
    } finally {
      setRotating(false);
    }
  };

  const recentChats = conversations
    .slice()
    .sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt))
    .slice(0, 5);
  const groupConversation =
    conversations.find((conversation) => conversation.id === circle?.groupConversationId) ??
    conversations.find((conversation) => conversation.type === 'GROUP');
  const circleChatPath = circle?.groupConversationId
    ? `/chat/${circle.groupConversationId}`
    : groupConversation
      ? `/chat/${groupConversation.id}`
      : '/chat';

  return (
    <AppShell>
      <div className="max-w-6xl w-full mx-auto px-4 py-6 sm:py-8 space-y-6 animate-fade-in">
        {error && (
          <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-600 dark:text-red-400 flex items-center justify-between gap-3">
            <span>{error}</span>
            <button
              type="button"
              onClick={loadDashboard}
              className="text-xs font-semibold underline shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {showSkeleton ? (
          <DashboardSkeleton />
        ) : (
          <>
        <header className="meshly-dashboard-hero relative overflow-hidden rounded-3xl border border-gray-200 dark:border-cc-darkBorder bg-white dark:bg-cc-darkPanel p-5 sm:p-7 shadow-lg">
          <div
            aria-hidden="true"
            className="absolute -right-20 -top-24 h-64 w-64 rounded-full bg-[#197278]/20 blur-3xl"
          />
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <MeshlyLogoMark className="h-11 w-11 shrink-0" />
              <div>
                <p className="text-lg font-extrabold tracking-tight text-gray-900 dark:text-white">
                  Meshly
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Bring what matters together.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 sm:justify-end">
              {membership?.role === 'ADMIN' && (
                <Link
                  to="/approvals"
                  aria-label={`Join requests${pendingCount > 0 ? `, ${pendingCount} pending` : ''}`}
                  className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-gray-200 bg-gray-50 text-gray-600 transition hover:border-[#197278] hover:text-[#197278] dark:border-cc-darkBorder dark:bg-cc-darkElevated dark:text-gray-300 dark:hover:text-[#268D88]"
                >
                  <Bell className="h-4 w-4" />
                  {pendingCount > 0 && (
                    <span className="absolute -right-1 -top-1 inline-flex min-w-5 items-center justify-center rounded-full bg-[#197278] px-1 text-[10px] font-bold leading-5 text-white">
                      {pendingCount}
                    </span>
                  )}
                </Link>
              )}
              <Link
                to="/settings"
                aria-label="Settings"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-gray-200 bg-gray-50 text-gray-600 transition hover:border-[#197278] hover:text-[#197278] dark:border-cc-darkBorder dark:bg-cc-darkElevated dark:text-gray-300 dark:hover:text-[#268D88]"
              >
                <Settings className="h-4 w-4" />
              </Link>
              {user && (
                <div className="flex min-w-0 items-center gap-2.5 rounded-full border border-gray-200 bg-gray-50 py-1.5 pl-1.5 pr-3 dark:border-cc-darkBorder dark:bg-cc-darkElevated">
                  <Avatar
                    name={user.displayName}
                    color={user.avatarColor}
                    isOnline={socketConnected}
                    size="sm"
                  />
                  <div className="hidden min-w-0 sm:block">
                    <p className="max-w-32 truncate text-xs font-semibold text-gray-900 dark:text-white">
                      {user.displayName}
                    </p>
                    <p className="max-w-32 truncate text-[11px] text-gray-500 dark:text-gray-400">
                      @{user.username}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="relative mt-7 sm:mt-9">
            <p className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-[#197278]/30 bg-[#197278]/10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-[#197278] dark:text-[#54b9af]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#268D88]" />
              {user?.role === 'HOST_ADMIN' ? 'Host administrator' : 'Your private space'}
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white sm:text-3xl">
              Welcome back, {user?.username}
            </h1>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
              Bring your circle closer.
            </p>
          </div>
        </header>

        {/* No active circle yet */}
        {!loadingData && !membership && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {user?.role === 'HOST_ADMIN' ? (
              <div className="group rounded-2xl border border-gray-200 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-[#197278]/50 hover:shadow-lg dark:border-cc-darkBorder dark:bg-cc-darkPanel sm:p-6">
                <div>
                  <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-[#197278]/10 text-[#197278] dark:text-[#54b9af]">
                    <Users className="h-5 w-5" />
                  </div>
                  <h2 className="text-lg font-bold text-gray-900 dark:text-white">Create Circle</h2>
                  <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                    Start your private circle and bring your people together.
                  </p>
                </div>
                <Link
                  to="/create-circle"
                  className="mt-5 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#197278] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#268D88] active:scale-[0.98]"
                >
                  Create <ArrowUpRight className="h-4 w-4" />
                </Link>
              </div>
            ) : (
              <div className="group rounded-2xl border border-gray-200 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-[#197278]/50 hover:shadow-lg dark:border-cc-darkBorder dark:bg-cc-darkPanel sm:p-6">
                <div>
                  <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-[#197278]/10 text-[#197278] dark:text-[#54b9af]">
                    <KeyRound className="w-5 h-5" />
                  </div>
                  <h2 className="text-lg font-bold text-gray-900 dark:text-white">Join Circle</h2>
                  <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                    Join your people using their private invitation code.
                  </p>
                </div>
                <Link
                  to="/join-circle"
                  className="mt-5 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#197278] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#268D88] active:scale-[0.98]"
                >
                  Join <ArrowUpRight className="h-4 w-4" />
                </Link>
              </div>
            )}

            {pendingRequest && (
              <div className="flex flex-col justify-between rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5 sm:p-6">
                <div>
                  <div className="flex items-center gap-2 text-amber-600 dark:text-amber-300 font-semibold text-sm mb-2">
                    <Clock className="w-4 h-4" /> Pending Approval
                  </div>
                  <h3 className="text-lg font-bold">{pendingRequest.circleName}</h3>
                  <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">
                    Your join request has been sent to the Host Admin. Once approved, this page
                    updates automatically.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={refreshMe}
                  className="mt-4 self-start inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:underline"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Check Status
                </button>
              </div>
            )}
          </div>
        )}

        <section className="space-y-4">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#197278] dark:text-[#54b9af]">
                Your private space
              </p>
              <h2 className="mt-1 text-xl font-bold text-gray-900 dark:text-white">My Circles</h2>
            </div>
            {membership && circle && (
              <span className="rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-medium text-gray-600 dark:border-cc-darkBorder dark:bg-cc-darkPanel dark:text-gray-300">
                1 circle
              </span>
            )}
          </div>

          {!membership && !loadingData && (
            <div className="rounded-2xl border border-dashed border-gray-300 bg-white/70 px-5 py-8 text-center dark:border-cc-darkBorder dark:bg-cc-darkPanel/70">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#197278]/10 text-[#197278] dark:text-[#54b9af]">
                <Users className="h-5 w-5" />
              </div>
              <h3 className="mt-3 font-semibold text-gray-900 dark:text-white">No circles yet</h3>
              <p className="mx-auto mt-1 max-w-md text-sm text-gray-500 dark:text-gray-400">
                {user?.role === 'HOST_ADMIN'
                  ? 'Create your private circle to start bringing everyone together.'
                  : 'Join a circle with an invitation code to see its members and conversations here.'}
              </p>
            </div>
          )}

        {membership && circle && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 space-y-5 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm transition duration-200 hover:border-[#197278]/40 dark:border-cc-darkBorder dark:bg-cc-darkPanel sm:p-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <Link
                  to={circleChatPath}
                  className="flex min-w-0 items-center gap-3 rounded-xl outline-none transition hover:opacity-80 focus-visible:ring-2 focus-visible:ring-[#268D88]"
                >
                  <Avatar name={circle.name} size="lg" />
                  <div className="min-w-0">
                    <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-[#197278]/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#197278] dark:text-[#54b9af]">
                      Private circle
                    </span>
                    <h3 className="truncate text-lg font-bold text-gray-900 dark:text-white">
                      {circle.name}
                    </h3>
                    {circle.description && (
                      <p className="mt-0.5 line-clamp-2 text-sm text-gray-500 dark:text-gray-400">
                        {circle.description}
                      </p>
                    )}
                  </div>
                  <ChevronRight className="ml-auto h-5 w-5 shrink-0 text-gray-400" />
                </Link>
                <div className="shrink-0 text-left sm:text-right">
                  <div className="text-xl font-bold text-[#197278] dark:text-[#54b9af] sm:text-2xl">
                    {circle.memberCount} / {circle.maxMembers}
                  </div>
                  <div className="text-xs text-gray-500 dark:text-gray-400">
                    members
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-x-5 gap-y-2 border-y border-gray-100 py-3 text-xs text-gray-500 dark:border-cc-darkBorder dark:text-gray-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  {members.filter((member) => member.isOnline).length} online
                </span>
                <span>
                  {circle.remainingSlots} {circle.remainingSlots === 1 ? 'space' : 'spaces'} left
                </span>
                {groupConversation?.lastMessage && (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    Last activity {formatMessageTime(groupConversation.lastMessage.createdAt)}
                  </span>
                )}
              </div>

              {/* Admin Invitation Code Box */}
              {membership.role === 'ADMIN' && circle.inviteCode && (
                <div className="p-4 rounded-xl bg-gray-50 dark:bg-cc-darkElevated border border-gray-200 dark:border-cc-darkBorder space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                      Circle Invitation Code
                    </span>
                    <button
                      type="button"
                      onClick={handleRotateCode}
                      disabled={rotating}
                      className="inline-flex items-center gap-1 text-xs font-medium text-cc-green hover:underline disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${rotating ? 'animate-spin' : ''}`} />
                      Rotate Code
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <code className="text-lg sm:text-xl font-mono font-bold tracking-wider text-gray-900 dark:text-white select-all">
                      {circle.inviteCode}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cc-green/15 text-cc-green dark:text-cc-greenBright text-xs font-semibold hover:bg-cc-green/25 transition"
                    >
                      {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedCode ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
              )}

              {/* Quick Actions */}
              <div className="flex flex-wrap gap-3">
                <Link
                  to={circleChatPath}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cc-green text-white text-sm font-semibold hover:bg-cc-greenBright transition"
                >
                  <MessageCircle className="w-4 h-4" /> Group & Direct Chats
                </Link>
                <Link
                  to="/members"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gray-100 dark:bg-cc-darkElevated text-sm font-semibold hover:bg-gray-200 dark:hover:bg-gray-700 transition"
                >
                  <Users className="w-4 h-4" /> Manage Members
                </Link>
                {membership.role === 'ADMIN' && (
                  <Link
                    to="/approvals"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gray-100 dark:bg-cc-darkElevated text-sm font-semibold hover:bg-gray-200 dark:hover:bg-gray-700 transition"
                  >
                    <ShieldCheck className="w-4 h-4" /> Join Requests
                    {pendingCount > 0 && (
                      <span className="px-1.5 py-0.5 text-xs rounded-full bg-cc-green text-white">
                        {pendingCount}
                      </span>
                    )}
                  </Link>
                )}
              </div>
            </div>

            {/* Online Members Card */}
            <div className="bg-white dark:bg-cc-darkPanel border border-gray-200 dark:border-cc-darkBorder rounded-2xl p-5 shadow-sm">
              <h3 className="text-sm font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-3">
                Circle Friends ({members.length}/{circle.maxMembers})
              </h3>
              <div className="space-y-3">
                {members.map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar
                        name={m.displayName}
                        color={m.avatarColor}
                        isOnline={m.isOnline}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{m.displayName}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                          @{m.username} {m.role === 'ADMIN' ? '· Admin' : ''}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-medium ${
                        m.isOnline ? 'text-cc-green dark:text-cc-greenBright' : 'text-gray-400'
                      }`}
                    >
                      {m.isOnline ? 'Online' : 'Offline'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
        </section>

        <section className="space-y-4">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#197278] dark:text-[#54b9af]">
                Stay connected
              </p>
              <h2 className="mt-1 text-xl font-bold text-gray-900 dark:text-white">Recent Chats</h2>
            </div>
            {membership && (
              <Link
                to="/chat"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#197278] transition hover:text-[#268D88] dark:text-[#54b9af]"
              >
                All chats <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>

          {recentChats.length > 0 ? (
            <div className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white dark:divide-cc-darkBorder dark:border-cc-darkBorder dark:bg-cc-darkPanel">
              {recentChats.map((conversation) => {
                const title = getConversationTitle(conversation, user?.id, circle?.name ?? undefined);
                const message = conversation.lastMessage;
                const time = message ? formatMessageTime(message.createdAt) : '';
                return (
                  <Link
                    key={conversation.id}
                    to={`/chat/${conversation.id}`}
                    className="group flex min-w-0 items-center gap-3 px-4 py-3.5 transition hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#268D88] dark:hover:bg-cc-darkElevated/70 sm:px-5"
                  >
                    <Avatar
                      name={title}
                      color={getConversationColor(conversation, user?.id)}
                      isOnline={getConversationOnline(conversation, user?.id)}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">
                          {title}
                        </p>
                        <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-500 dark:bg-cc-darkElevated dark:text-gray-400">
                          {conversation.type === 'GROUP' ? 'Group' : 'Direct'}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-gray-500 dark:text-gray-400">
                        {getMessagePreview(conversation, user?.id)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1 text-[11px] text-gray-400">
                      {time}
                      <ChevronRight className="h-4 w-4 transition group-hover:translate-x-0.5 group-hover:text-[#197278]" />
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-gray-300 bg-white/70 px-5 py-7 text-center dark:border-cc-darkBorder dark:bg-cc-darkPanel/70">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#197278]/10 text-[#197278] dark:text-[#54b9af]">
                <MessageCircle className="h-5 w-5" />
              </div>
              <h3 className="mt-3 text-sm font-semibold text-gray-900 dark:text-white">
                No recent chats
              </h3>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                {membership
                  ? 'Your circle conversations will appear here.'
                  : 'Join a circle to start messaging with your people.'}
              </p>
            </div>
          )}
        </section>

        {/* Easy Wi-Fi / Hotspot Connection & QR Code */}
        {networkInfo && (
          <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-cc-darkBorder dark:bg-cc-darkPanel sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wifi className="w-5 h-5 text-cc-teal dark:text-cc-salmon" />
                <h3 className="text-base font-bold">Connect Friends (Wi-Fi / Hotspot)</h3>
              </div>
              <span className="text-xs font-mono px-2.5 py-1 rounded-full bg-cc-lightElevated dark:bg-cc-darkElevated border border-gray-200 dark:border-cc-darkBorder self-start sm:self-auto">
                Host Port: {networkInfo.port}
              </span>
            </div>

            {networkInfo.urls.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-center">
                <div className="flex flex-col items-center justify-center p-4 rounded-2xl bg-white border border-gray-200 shadow-sm w-fit mx-auto md:mx-0">
                  <QRCodeSVG
                    value={networkInfo.urls[0]}
                    size={136}
                    bgColor="#ffffff"
                    fgColor="#283d3b"
                    level="M"
                  />
                  <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-cc-darkGreen">
                    <QrCode className="w-3.5 h-3.5" /> Scan on Android
                  </span>
                </div>

                <div className="md:col-span-2 space-y-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-1.5">
                      Connection URLs (same Wi-Fi or hotspot required)
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {networkInfo.urls.map((url) => (
                        <button
                          key={url}
                          type="button"
                          onClick={() => handleCopyUrl(url)}
                          className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-cc-lightElevated dark:bg-cc-darkElevated border border-gray-200 dark:border-cc-darkBorder text-xs font-mono hover:border-cc-teal transition"
                        >
                          <span>{url}</span>
                          {copiedUrl === url ? (
                            <Check className="w-3.5 h-3.5 text-cc-teal" />
                          ) : (
                            <Copy className="w-3.5 h-3.5 text-gray-400" />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-cc-lightElevated dark:bg-cc-darkElevated border border-gray-200 dark:border-cc-darkBorder text-xs space-y-1.5">
                    <div className="flex items-center gap-1.5 font-semibold text-cc-teal dark:text-cc-salmon">
                      <Smartphone className="w-4 h-4" /> How friends connect on Android:
                    </div>
                    <ol className="list-decimal list-inside space-y-1 text-gray-600 dark:text-gray-300">
                      <li>
                        Manually enable <strong>Wi-Fi</strong> or <strong>Windows Mobile Hotspot</strong> on this host laptop (browsers cannot turn on hotspots automatically).
                      </li>
                      <li>
                        Connect friends&apos; phones to the same Wi-Fi/hotspot (disable &ldquo;Switch to mobile data&rdquo; if offline).
                      </li>
                      <li>
                        Scan the QR code or open the URL above in Android Chrome, register, and enter the invitation code.
                      </li>
                    </ol>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-gray-500 dark:text-gray-400">
                No active LAN IPv4 address detected. Connect this laptop to Wi-Fi or turn on Windows Mobile Hotspot manually, then refresh.
              </p>
            )}
          </div>
        )}
          </>
        )}
      </div>
    </AppShell>
  );
}

