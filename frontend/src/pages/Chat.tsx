import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Download,
  ImagePlus,
  MessageCircle,
  Search,
  Send,
  Smile,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { Avatar } from '../components/common/Avatar';
import { MeshlyLogoMark } from '../components/common/MeshlyLogo';
import {
  ConversationsListSkeleton,
  ChatPaneSkeleton,
  Skeleton,
} from '../components/common/Skeleton';
import { STICKER_PACK, StickerBadge } from '../components/chat/StickerPack';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { api, ApiClientError } from '../services/api';
import { getSocket } from '../services/socket';
import type { CircleMemberDTO, ConversationDTO, MessageDTO } from '../types';

const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_PHOTO_SIZE = 5 * 1024 * 1024;

function createClientMessageId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function PhotoThumbnail({
  url,
  name,
  onOpen,
}: {
  url: string;
  name: string;
  onOpen: () => void;
}) {
  const [loaded, setLoaded] = useState(false);

  return (
    <button
      type="button"
      onClick={onOpen}
      className="relative block mb-1.5 rounded-xl overflow-hidden bg-black/10 focus:outline-none focus:ring-2 focus:ring-cc-teal"
    >
      {!loaded && <Skeleton className="w-48 h-40 rounded-xl" />}
      <img
        src={url}
        alt={name}
        loading="lazy"
        onLoad={() => setLoaded(true)}
        className={`max-h-64 w-auto max-w-full object-cover rounded-xl transition-opacity duration-200 ${
          loaded ? 'opacity-100' : 'opacity-0 absolute inset-0'
        }`}
      />
    </button>
  );
}

export function Chat() {
  const { conversationId: routeConvId } = useParams<{ conversationId?: string }>();
  const navigate = useNavigate();
  const { user, membership, socketConnected } = useAuth();
  const { theme } = useTheme();

  const [conversations, setConversations] = useState<ConversationDTO[]>([]);
  const [members, setMembers] = useState<CircleMemberDTO[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(routeConvId ?? null);
  const [messages, setMessages] = useState<MessageDTO[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [draft, setDraft] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [showStickers, setShowStickers] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<{ url: string; name: string } | null>(null);
  const [typingUsers, setTypingUsers] = useState<Record<string, string>>({});
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const showConvsSkeleton = loadingConvs;
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mobileShowList, setMobileShowList] = useState(!routeConvId);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);

  const clearSelectedPhoto = useCallback(() => {
    setSelectedFile(null);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const loadConversationsAndMembers = useCallback(async () => {
    setLoadingConvs(true);
    try {
      const [convRes, memRes] = await Promise.all([
        api.listConversations(),
        api.listMembers(),
      ]);
      setConversations(convRes.conversations);
      setMembers(memRes.members);

      if (!routeConvId && !activeConvId && convRes.conversations.length > 0) {
        const group = convRes.conversations.find((c) => c.type === 'GROUP');
        setActiveConvId((group ?? convRes.conversations[0]).id);
      }
    } catch (err) {
      if (err instanceof ApiClientError) setError(err.message);
    } finally {
      setLoadingConvs(false);
    }
  }, [routeConvId, activeConvId]);

  useEffect(() => {
    if (routeConvId) {
      setActiveConvId(routeConvId);
      setMobileShowList(false);
    }
  }, [routeConvId]);

  useEffect(() => {
    loadConversationsAndMembers();
  }, [loadConversationsAndMembers]);

  const loadMessages = useCallback(async (convId: string) => {
    setLoadingMsgs(true);
    setError(null);
    try {
      const res = await api.listMessages(convId, 100);
      setMessages(res.messages);
      const socket = getSocket();
      socket?.emit('conversation:join', { conversationId: convId });
    } catch (err) {
      if (err instanceof ApiClientError) setError(err.message);
    } finally {
      setLoadingMsgs(false);
    }
  }, []);

  useEffect(() => {
    if (activeConvId) {
      loadMessages(activeConvId);
      setTypingUsers({});
      clearSelectedPhoto();
    }
  }, [activeConvId, loadMessages, clearSelectedPhoto]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeConvId]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const onReconnect = () => {
      if (activeConvId) {
        loadMessages(activeConvId);
      }
      loadConversationsAndMembers();
    };

    const onNewMessage = (msg: MessageDTO) => {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === msg.conversationId
            ? { ...c, lastMessage: msg, updatedAt: msg.createdAt }
            : c
        )
      );

      if (msg.conversationId === activeConvId) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          return [...prev, msg];
        });
        if (msg.senderId !== user?.id) {
          socket.emit('message:ack_delivered', {
            messageId: msg.id,
            conversationId: msg.conversationId,
          });
        }
      }
    };

    const onMessageStatus = (data: {
      messageId: string;
      conversationId: string;
      status: string;
    }) => {
      if (data.conversationId !== activeConvId) return;
      if (data.status === 'DELIVERED') {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === data.messageId
              ? { ...m, isDelivered: true, deliveredCount: Math.max(1, m.deliveredCount) }
              : m
          )
        );
      }
    };

    const onMessageDeleted = (data: { messageId: string; conversationId: string }) => {
      if (data.conversationId !== activeConvId) return;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === data.messageId
            ? {
                ...m,
                isDeleted: true,
                content: 'This message was deleted',
                attachment: null,
              }
            : m
        )
      );
    };

    const onTyping = (data: {
      conversationId: string;
      userId: string;
      displayName: string;
      isTyping: boolean;
    }) => {
      if (data.conversationId !== activeConvId || data.userId === user?.id) return;
      setTypingUsers((prev) => {
        const next = { ...prev };
        if (data.isTyping) {
          next[data.userId] = data.displayName;
        } else {
          delete next[data.userId];
        }
        return next;
      });
    };

    const onPresence = (data: { userId: string; isOnline: boolean }) => {
      setMembers((prev) =>
        prev.map((m) => (m.userId === data.userId ? { ...m, isOnline: data.isOnline } : m))
      );
      setConversations((prev) =>
        prev.map((c) => ({
          ...c,
          participants: c.participants.map((p) =>
            p.userId === data.userId ? { ...p, isOnline: data.isOnline } : p
          ),
        }))
      );
    };

    socket.on('connect', onReconnect);
    socket.on('message:new', onNewMessage);
    socket.on('message:status', onMessageStatus);
    socket.on('message:deleted', onMessageDeleted);
    socket.on('typing:update', onTyping);
    socket.on('presence:update', onPresence);

    return () => {
      socket.off('connect', onReconnect);
      socket.off('message:new', onNewMessage);
      socket.off('message:status', onMessageStatus);
      socket.off('message:deleted', onMessageDeleted);
      socket.off('typing:update', onTyping);
      socket.off('presence:update', onPresence);
    };
  }, [activeConvId, user?.id, socketConnected, loadMessages, loadConversationsAndMembers]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConvId) ?? null,
    [conversations, activeConvId]
  );

  const getConversationDisplay = (conv: ConversationDTO) => {
    if (conv.type === 'GROUP') {
      return {
        title: conv.title || membership?.circleName || 'Circle Group Chat',
        subtitle: `${members.filter((m) => m.isOnline).length} online · ${members.length} members`,
        color: '#197278',
        isOnline: undefined as boolean | undefined,
        isGroup: true,
      };
    }
    const other = conv.participants.find((p) => p.userId !== user?.id);
    return {
      title: other?.displayName ?? 'Direct Chat',
      subtitle: other?.isOnline ? 'Online' : 'Offline',
      color: other?.avatarColor ?? '#0284c7',
      isOnline: other?.isOnline ?? false,
      isGroup: false,
    };
  };

  const normalizedSearch = searchQuery.trim().toLocaleLowerCase();
  const filteredConversations = normalizedSearch
    ? conversations.filter((conversation) => {
        const display = getConversationDisplay(conversation);
        const lastMessage = conversation.lastMessage;
        return (
          display.title.toLocaleLowerCase().includes(normalizedSearch) ||
          lastMessage?.content.toLocaleLowerCase().includes(normalizedSearch) ||
          lastMessage?.senderDisplayName.toLocaleLowerCase().includes(normalizedSearch) ||
          conversation.participants.some((participant) =>
            participant.displayName.toLocaleLowerCase().includes(normalizedSearch)
          )
        );
      })
    : conversations;

  const handleSelectConversation = (convId: string) => {
    setActiveConvId(convId);
    setMobileShowList(false);
    navigate(`/chat/${convId}`, { replace: true });
  };

  const handleOpenDirectWithMember = async (targetUserId: string) => {
    try {
      const res = await api.getOrCreateDirectConversation(targetUserId);
      await loadConversationsAndMembers();
      handleSelectConversation(res.conversationId);
    } catch (err) {
      if (err instanceof ApiClientError) setError(err.message);
    }
  };

  const stopTypingNow = () => {
    if (!activeConvId) return;
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    if (isTypingRef.current) {
      isTypingRef.current = false;
      getSocket()?.emit('typing:stop', { conversationId: activeConvId });
    }
  };

  const handleDraftChange = (value: string) => {
    setDraft(value);
    if (!activeConvId) return;
    const socket = getSocket();
    if (!socket?.connected) return;

    if (!isTypingRef.current && value.trim().length > 0) {
      isTypingRef.current = true;
      socket.emit('typing:start', { conversationId: activeConvId });
    }
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      stopTypingNow();
    }, 1800);
  };

  const handlePickPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_PHOTO_TYPES.includes(file.type.toLowerCase())) {
      setError('Only JPEG, PNG, WebP, and GIF images are supported.');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_PHOTO_SIZE) {
      setError('Photo size cannot exceed 5 MB.');
      e.target.value = '';
      return;
    }

    setSelectedFile(file);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
  };

  const handleSendSticker = async (stickerId: string) => {
    if (!activeConvId || sending) return;
    setShowStickers(false);
    setError(null);
    setSending(true);
    stopTypingNow();

    const clientMessageId = createClientMessageId();
    const socket = getSocket();

    try {
      if (socket?.connected) {
        await new Promise<void>((resolve, reject) => {
          socket.timeout(5000).emit(
            'message:send',
            {
              conversationId: activeConvId,
              content: '[Sticker]',
              messageType: 'STICKER',
              stickerId,
              clientMessageId,
            },
            (err: unknown, res: { ok?: boolean; message?: MessageDTO; error?: { message: string } }) => {
              if (err) {
                reject(new Error('TIMEOUT'));
                return;
              }
              if (!res?.ok || !res.message) {
                reject(new Error(res?.error?.message || 'Failed to send sticker'));
                return;
              }
              setMessages((prev) =>
                prev.some((m) => m.id === res.message!.id) ? prev : [...prev, res.message!]
              );
              resolve();
            }
          );
        });
      } else {
        const res = await api.sendMessageHttp(activeConvId, '[Sticker]', clientMessageId, {
          messageType: 'STICKER',
          stickerId,
        });
        setMessages((prev) =>
          prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
        );
      }
    } catch {
      try {
        const res = await api.sendMessageHttp(activeConvId, '[Sticker]', clientMessageId, {
          messageType: 'STICKER',
          stickerId,
        });
        setMessages((prev) =>
          prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
        );
      } catch (httpErr) {
        setError(httpErr instanceof ApiClientError ? httpErr.message : 'Failed to send sticker.');
      }
    } finally {
      setSending(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = draft.trim();
    if ((!content && !selectedFile) || !activeConvId || sending) return;

    setError(null);
    setSending(true);
    stopTypingNow();

    const clientMessageId = createClientMessageId();

    try {
      if (selectedFile) {
        const res = await api.sendPhotoMessage(activeConvId, selectedFile, content, clientMessageId);
        setMessages((prev) =>
          prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
        );
        clearSelectedPhoto();
        setDraft('');
        return;
      }

      const socket = getSocket();
      if (socket?.connected) {
        await new Promise<void>((resolve, reject) => {
          socket.timeout(5000).emit(
            'message:send',
            { conversationId: activeConvId, content, clientMessageId },
            (err: unknown, res: { ok?: boolean; message?: MessageDTO; error?: { message: string } }) => {
              if (err) {
                reject(new Error('TIMEOUT'));
                return;
              }
              if (!res?.ok || !res.message) {
                reject(new Error(res?.error?.message || 'Failed to send message'));
                return;
              }
              setMessages((prev) =>
                prev.some((m) => m.id === res.message!.id) ? prev : [...prev, res.message!]
              );
              resolve();
            }
          );
        });
      } else {
        const res = await api.sendMessageHttp(activeConvId, content, clientMessageId);
        setMessages((prev) =>
          prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
        );
      }
      setDraft('');
    } catch (err) {
      if (err instanceof Error && err.message === 'TIMEOUT') {
        try {
          const res = await api.sendMessageHttp(activeConvId, content, clientMessageId);
          setMessages((prev) =>
            prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
          );
          setDraft('');
        } catch (httpErr) {
          setError(httpErr instanceof ApiClientError ? httpErr.message : 'Failed to send message.');
        }
      } else {
        setError(err instanceof Error ? err.message : 'Failed to send message.');
      }
    } finally {
      setSending(false);
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    try {
      await api.deleteMessage(messageId);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? {
                ...m,
                isDeleted: true,
                content: 'This message was deleted',
                attachment: null,
              }
            : m
        )
      );
    } catch (err) {
      if (err instanceof ApiClientError) setError(err.message);
    }
  };

  const typingNames = Object.values(typingUsers);
  const otherMembers = members.filter((m) => m.userId !== user?.id);

  return (
    <AppShell hideMobileNav={!mobileShowList}>
      <div
        className={`meshly-chat-container ${
          !mobileShowList ? 'meshly-chat-container--conversation-open' : ''
        } flex-1 flex max-w-6xl w-full mx-auto lg:my-3 lg:rounded-2xl overflow-hidden border-x lg:border border-gray-200 dark:border-cc-darkBorder bg-white dark:bg-cc-darkPanel shadow-sm lg:h-[calc(100dvh-4.8rem)]`}
      >
        {/* Left Sidebar: Conversations + Friends */}
        <aside
          className={`${
            mobileShowList ? 'flex' : 'hidden'
          } md:flex flex-col w-full md:w-80 shrink-0 border-r border-gray-200 dark:border-cc-darkBorder bg-white dark:bg-cc-darkPanel`}
        >
          <div className="space-y-4 border-b border-gray-200 bg-white p-4 dark:border-cc-darkBorder dark:bg-cc-darkPanel">
            <div className="flex items-center gap-3">
              <MeshlyLogoMark className="h-9 w-9 shrink-0" />
              <div className="min-w-0">
                <h2 className="truncate text-base font-bold text-gray-900 dark:text-white">Chats</h2>
                <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                  {membership?.circleName ?? 'Private conversations'} · {members.length}/15 members
                </p>
              </div>
            </div>
            <label className="flex h-10 items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 px-3 text-gray-400 transition focus-within:border-[#268D88] focus-within:ring-2 focus-within:ring-[#268D88]/15 dark:border-cc-darkBorder dark:bg-[#0c1211]">
              <Search className="h-4 w-4 shrink-0" />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search conversations"
                aria-label="Search conversations"
                className="min-w-0 flex-1 bg-transparent text-sm text-gray-900 outline-none placeholder:text-gray-400 dark:text-white dark:placeholder:text-gray-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear conversation search"
                  className="rounded-full p-1 text-gray-400 transition hover:bg-gray-200 hover:text-gray-700 dark:hover:bg-cc-darkElevated dark:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </label>
          </div>

          <div className="flex-1 overflow-y-auto bg-gray-50/60 dark:bg-[#050707]">
            {showConvsSkeleton ? (
              <ConversationsListSkeleton />
            ) : loadingConvs ? null : (
              <>
                {filteredConversations.length === 0 && (
                  <div className="px-5 py-10 text-center">
                    <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#197278]/10 text-[#197278] dark:text-[#54b9af]">
                      <MessageCircle className="h-5 w-5" />
                    </div>
                    <p className="mt-3 text-sm font-semibold text-gray-800 dark:text-white">
                      {normalizedSearch ? 'No matching conversations' : 'No conversations yet'}
                    </p>
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      {normalizedSearch
                        ? 'Try another name or message.'
                        : 'Start a direct chat with someone in your circle.'}
                    </p>
                  </div>
                )}
                {filteredConversations.map((conv) => {
                  const info = getConversationDisplay(conv);
                  const active = conv.id === activeConvId;
                  const lastMessage = conv.lastMessage;
                  const senderPrefix = lastMessage ? `${lastMessage.senderDisplayName}: ` : '';
                  const lastPreview = lastMessage
                    ? lastMessage.isDeleted
                      ? `${senderPrefix}Message deleted`
                      : lastMessage.messageType === 'STICKER'
                        ? `${senderPrefix}Sticker`
                        : lastMessage.attachment && !lastMessage.content
                          ? `${senderPrefix}Photo`
                          : `${senderPrefix}${lastMessage.content}`
                    : info.subtitle;
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => handleSelectConversation(conv.id)}
                      aria-pressed={active}
                      className={`flex w-full items-center gap-3 border-l-2 px-4 py-3.5 text-left transition duration-150 ${
                        active
                          ? 'border-[#268D88] bg-[#197278]/10 dark:bg-[#151C1B]'
                          : 'border-transparent hover:bg-white dark:hover:bg-[#151C1B]/70'
                      }`}
                    >
                      <Avatar
                        name={info.title}
                        color={info.color}
                        isOnline={info.isGroup ? undefined : info.isOnline}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-semibold text-gray-900 dark:text-white">
                            {info.title}
                          </span>
                          {lastMessage && (
                            <span className="shrink-0 text-[11px] text-gray-400">
                              {formatTime(lastMessage.createdAt)}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-gray-500 dark:text-gray-400">
                          {lastPreview}
                        </p>
                      </div>
                    </button>
                  );
                })}

                {/* Quick 1:1 Direct Chat starters */}
                {otherMembers.length > 0 && !normalizedSearch && (
                  <div className="p-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 px-1 mb-2">
                      Direct Message a Friend
                    </p>
                    <div className="space-y-1">
                      {otherMembers.map((m) => (
                        <button
                          key={m.userId}
                          type="button"
                          onClick={() => handleOpenDirectWithMember(m.userId)}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-gray-50 dark:hover:bg-cc-darkElevated text-left transition"
                        >
                          <Avatar
                            name={m.displayName}
                            color={m.avatarColor}
                            isOnline={m.isOnline}
                            size="sm"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold truncate">{m.displayName}</p>
                            <p className="text-[11px] text-gray-400">
                              {m.isOnline ? 'Online' : 'Offline'}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </aside>

        {/* Right Pane: Active Chat */}
        <section
          className={`${
            mobileShowList ? 'hidden' : 'flex'
          } md:flex flex-1 flex-col min-w-0`}
        >
          {loadingMsgs || (loadingConvs && !activeConversation) ? (
            <ChatPaneSkeleton />
          ) : activeConversation ? (
            <>
              {/* Chat Header */}
              {(() => {
                const header = getConversationDisplay(activeConversation);
                return (
                  <div className="min-h-14 border-b border-gray-200 bg-white px-3 py-2 dark:border-cc-darkBorder dark:bg-[#151C1B] sm:px-5 flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => setMobileShowList(true)}
                      className="md:hidden -ml-1 rounded-xl p-2 text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-cc-darkElevated dark:hover:text-white"
                      aria-label="Back to chats"
                    >
                      <ArrowLeft className="w-5 h-5" />
                    </button>
                    <Avatar
                      name={header.title}
                      color={header.color}
                      isOnline={header.isOnline}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-sm font-bold text-gray-900 dark:text-white">
                        {header.title}
                      </h3>
                      <p className="truncate text-[11px] text-gray-500 dark:text-[#A7B5B3]">
                        {typingNames.length > 0
                          ? `${typingNames.join(', ')} typing...`
                          : header.subtitle}
                      </p>
                    </div>
                    {header.isGroup && (
                      <button
                        type="button"
                        onClick={() => navigate('/members')}
                        aria-label="View circle members"
                        title="View circle members"
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-gray-200 text-gray-500 transition hover:border-[#268D88] hover:text-[#268D88] dark:border-cc-darkBorder dark:text-gray-300"
                      >
                        <Users className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                );
              })()}

              {/* Messages Feed */}
              <div
                className={`flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 py-4 ${
                  theme === 'dark' ? 'chat-wallpaper-dark' : 'chat-wallpaper-light'
                }`}
              >
                {error && (
                  <div className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/30 text-xs text-red-600 dark:text-red-300 text-center">
                    {error}
                  </div>
                )}

                {messages.length === 0 ? (
                  <div className="flex min-h-full flex-col items-center justify-center px-4 py-12 text-center">
                    <div className="mb-3 inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#197278]/15 text-[#268D88]">
                      <MessageCircle className="w-6 h-6" />
                    </div>
                    <p className="text-sm font-semibold text-gray-900 dark:text-white">
                      No messages yet
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                      Say hello or share a photo to start your private LAN conversation.
                    </p>
                  </div>
                ) : (
                  messages.map((msg, index) => {
                    const isMine = msg.senderId === user?.id;
                    const previousMessage = messages[index - 1];
                    const startsNewGroup =
                      !previousMessage ||
                      previousMessage.senderId !== msg.senderId ||
                      new Date(msg.createdAt).getTime() -
                        new Date(previousMessage.createdAt).getTime() >
                        5 * 60 * 1000;
                    const canDelete =
                      !msg.isDeleted && (isMine || membership?.role === 'ADMIN');
                    const messageGap = startsNewGroup ? 'mt-3' : 'mt-1';
                    const bubbleCorners = isMine
                      ? startsNewGroup
                        ? 'rounded-2xl rounded-br-md'
                        : 'rounded-2xl rounded-tr-md rounded-br-md'
                      : startsNewGroup
                        ? 'rounded-2xl rounded-bl-md'
                        : 'rounded-2xl rounded-tl-md rounded-bl-md';

                    return (
                      <div
                        key={msg.id}
                        className={`group flex items-end gap-2 ${isMine ? 'justify-end' : 'justify-start'} ${messageGap} animate-slide-up`}
                      >
                        {!isMine && (
                          startsNewGroup ? (
                            <Avatar
                              name={msg.senderDisplayName}
                              color={msg.senderAvatarColor}
                              size="sm"
                            />
                          ) : (
                            <span className="h-8 w-8 shrink-0" aria-hidden="true" />
                          )
                        )}
                        <div
                          className={`relative max-w-[84%] px-3.5 py-2 shadow-sm sm:max-w-[68%] ${
                            msg.messageType === 'STICKER' && !msg.isDeleted
                              ? 'bg-transparent shadow-none px-1 py-1'
                              : isMine
                                ? `${bubbleCorners} bg-[#197278] text-white`
                                : `${bubbleCorners} bg-[#263F3D] text-white`
                          }`}
                        >
                          {!isMine &&
                            startsNewGroup &&
                            activeConversation.type === 'GROUP' &&
                            msg.messageType !== 'STICKER' && (
                            <p
                              className="mb-1 text-xs font-bold"
                              style={{ color: msg.senderAvatarColor }}
                            >
                              {msg.senderDisplayName}
                            </p>
                            )}

                          {msg.messageType === 'STICKER' && !msg.isDeleted ? (
                            <div className="flex flex-col items-start">
                              {!isMine &&
                                startsNewGroup &&
                                activeConversation.type === 'GROUP' && (
                                <p
                                  className="mb-1 px-1 text-[11px] font-bold"
                                  style={{ color: msg.senderAvatarColor }}
                                >
                                  {msg.senderDisplayName}
                                </p>
                                )}
                              <StickerBadge stickerId={msg.stickerId} size="lg" />
                            </div>
                          ) : (
                            <>
                              {msg.attachment && !msg.isDeleted && (
                                <PhotoThumbnail
                                  url={msg.attachment.url}
                                  name={msg.attachment.name}
                                  onOpen={() =>
                                    setLightboxPhoto({
                                      url: msg.attachment!.url,
                                      name: msg.attachment!.name,
                                    })
                                  }
                                />
                              )}

                              {(msg.content || msg.isDeleted) && (
                                <p
                                  className={`text-sm whitespace-pre-wrap break-words ${
                                    msg.isDeleted
                                      ? 'italic opacity-70'
                                      : ''
                                  }`}
                                >
                                  {msg.content}
                                </p>
                              )}
                            </>
                          )}

                          <div
                            className={`flex items-center justify-end gap-1.5 mt-1 ${
                              msg.messageType === 'STICKER' && !msg.isDeleted
                                ? 'bg-black/25 dark:bg-black/40 text-white px-2 py-0.5 rounded-full w-fit ml-auto'
                                : ''
                            }`}
                          >
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => handleDeleteMessage(msg.id)}
                                title="Delete message"
                                aria-label="Delete message"
                                className={`opacity-70 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 p-0.5 transition mr-0.5 ${
                                  isMine && msg.messageType !== 'STICKER'
                                    ? 'text-white/75 hover:text-cc-salmon'
                                    : 'text-gray-400 hover:text-cc-coral'
                                }`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <span
                              className={`text-[10px] ${
                                isMine || msg.messageType === 'STICKER'
                                  ? 'text-white/80'
                                  : 'text-gray-500 dark:text-cc-cream/70'
                              }`}
                            >
                              {formatTime(msg.createdAt)}
                            </span>
                            {isMine && !msg.isDeleted && (
                              <span title={msg.isDelivered ? 'Delivered' : 'Sent'}>
                                {msg.isDelivered ? (
                                  <CheckCheck className="w-3.5 h-3.5 text-cc-salmon" />
                                ) : (
                                  <Check className="w-3.5 h-3.5 text-white/75" />
                                )}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Selected Photo Preview Strip */}
              {previewUrl && selectedFile && (
                <div className="flex shrink-0 items-center justify-between gap-3 border-t border-gray-200 bg-gray-50 px-3 py-2 dark:border-cc-darkBorder dark:bg-[#151C1B]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={previewUrl}
                      alt="Selected preview"
                      className="w-12 h-12 rounded-lg object-cover border border-gray-300 dark:border-cc-darkBorder shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{selectedFile.name}</p>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400">
                        {(selectedFile.size / 1024).toFixed(0)} KB · Ready to send
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={clearSelectedPhoto}
                    aria-label="Remove selected photo"
                    className="p-1.5 rounded-full hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-500"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Sticker Picker Popover */}
              {showStickers && (
                <div className="shrink-0 animate-slide-up border-t border-gray-200 bg-white px-3 py-3 dark:border-cc-darkBorder dark:bg-[#151C1B]">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-cc-cream/70">
                      Live Stickers
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowStickers(false)}
                      aria-label="Close sticker picker"
                      className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-cc-darkElevated text-gray-500"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-5 gap-2 max-h-44 overflow-y-auto">
                    {STICKER_PACK.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => handleSendSticker(s.id)}
                        className="flex items-center justify-center p-1 rounded-xl hover:bg-cc-lightElevated dark:hover:bg-cc-darkElevated transition"
                        title={`Send ${s.label} sticker`}
                      >
                        <StickerBadge stickerId={s.id} size="sm" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Message Composer */}
              <form
                onSubmit={handleSend}
                className="flex shrink-0 items-center gap-1.5 border-t border-gray-200 bg-white p-2 dark:border-cc-darkBorder dark:bg-[#151C1B] sm:gap-2 sm:p-3"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handlePickPhoto}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => setShowStickers((v) => !v)}
                  disabled={sending}
                  aria-label="Toggle stickers"
                  title="Send animated sticker"
                  className={`h-10 w-10 shrink-0 rounded-full flex items-center justify-center transition ${
                    showStickers
                      ? 'bg-[#197278] text-white'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-[#0c1211] dark:text-[#A7B5B3] dark:hover:bg-[#263F3D]'
                  }`}
                >
                  <Smile className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={sending}
                  aria-label="Attach photo"
                  title="Send photo (max 5 MB)"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-600 transition hover:bg-gray-200 dark:bg-[#0c1211] dark:text-[#A7B5B3] dark:hover:bg-[#263F3D]"
                >
                  <ImagePlus className="w-5 h-5" />
                </button>
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => handleDraftChange(e.target.value)}
                  placeholder={selectedFile ? 'Add a caption (optional)...' : 'Type a message...'}
                  maxLength={selectedFile ? 1000 : 4000}
                  aria-label={selectedFile ? 'Photo caption' : 'Type a message'}
                  className="h-11 min-w-0 flex-1 rounded-full border border-gray-200 bg-gray-50 px-4 text-sm text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-[#268D88] focus:ring-2 focus:ring-[#268D88]/15 dark:border-cc-darkBorder dark:bg-[#0c1211] dark:text-white dark:placeholder:text-gray-500"
                />
                <button
                  type="submit"
                  disabled={(!draft.trim() && !selectedFile) || sending}
                  aria-label="Send message"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#197278] text-white shadow transition hover:bg-[#268D88] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <MessageCircle className="w-12 h-12 text-cc-green/50 mb-3" />
              <p className="font-semibold">Select a conversation</p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Choose the circle group chat or a 1-to-1 friend chat.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Full-Screen Photo Lightbox */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-4 animate-fade-in"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className="w-full max-w-4xl flex items-center justify-between text-white mb-3"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="text-sm font-medium truncate pr-4">{lightboxPhoto.name}</span>
            <div className="flex items-center gap-2">
              <a
                href={lightboxPhoto.url}
                download={lightboxPhoto.name}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold"
              >
                <Download className="w-4 h-4" /> Save
              </a>
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                aria-label="Close photo viewer"
                className="p-2 rounded-full bg-white/10 hover:bg-white/20"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
          <img
            src={lightboxPhoto.url}
            alt={lightboxPhoto.name}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[82dvh] max-w-full object-contain rounded-xl shadow-2xl"
          />
        </div>
      )}
    </AppShell>
  );
}
