import type {
  ApiErrorResponse,
  AuthMeResponse,
  CircleDTO,
  CircleMemberDTO,
  ConversationDTO,
  JoinRequestDTO,
  MessageDTO,
  NetworkInfoResponse,
  UserDTO,
} from '../types';

let currentCsrfToken: string | null = null;

export function setCsrfToken(token: string | null) {
  currentCsrfToken = token;
}

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(options.body && !isFormData ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers as Record<string, string> | undefined),
  };

  if (method !== 'GET' && method !== 'HEAD' && currentCsrfToken) {
    headers['X-CSRF-Token'] = currentCsrfToken;
  }

  let res: Response;
  try {
    res = await fetch(path, {
      ...options,
      method,
      headers,
      credentials: 'include',
    });
  } catch {
    throw new ApiClientError(
      0,
      'NETWORK_UNAVAILABLE',
      'Cannot reach the Meshly host server. Check your Wi-Fi or hotspot connection.'
    );
  }

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const errBody = data as ApiErrorResponse | null;
    throw new ApiClientError(
      res.status,
      errBody?.error?.code ?? 'REQUEST_FAILED',
      errBody?.error?.message ?? `Request failed with status ${res.status}`
    );
  }

  return data as T;
}

export const api = {
  health: () => request<{ status: string; timestamp: string }>('/api/health'),
  networkInfo: () => request<NetworkInfoResponse>('/api/network/info'),

  setupStatus: () => request<{ initialized: boolean }>('/api/auth/setup-status'),
  register: (
    payload: { username: string; displayName: string; password: string },
    setupSecret?: string
  ) =>
    request<{ user: UserDTO; csrfToken: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: setupSecret ? { 'X-Host-Admin-Setup-Secret': setupSecret } : undefined,
    }),
  login: (payload: { username: string; password: string }) =>
    request<{ user: UserDTO; csrfToken: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  me: () => request<AuthMeResponse>('/api/auth/me'),
  updateProfile: (payload: {
    displayName?: string;
    avatarColor?: string;
    currentPassword?: string;
    newPassword?: string;
  }) =>
    request<{ user: UserDTO }>('/api/users/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  createCircle: (payload: { name: string; description?: string }) =>
    request<{ circle: CircleDTO }>('/api/circles', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  currentCircle: () => request<{ circle: CircleDTO }>('/api/circles/current'),
  rotateInviteCode: () =>
    request<{ inviteCode: string }>('/api/circles/invite/rotate', { method: 'POST' }),
  joinCircle: (payload: { inviteCode: string; note?: string }) =>
    request<{ request: JoinRequestDTO }>('/api/circles/join', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listJoinRequests: () => request<{ requests: JoinRequestDTO[] }>('/api/circles/requests'),
  approveJoinRequest: (requestId: string) =>
    request<{ ok: boolean }>(`/api/circles/requests/${requestId}/approve`, {
      method: 'POST',
    }),
  rejectJoinRequest: (requestId: string) =>
    request<{ ok: boolean }>(`/api/circles/requests/${requestId}/reject`, {
      method: 'POST',
    }),

  listMembers: (includeAll = false) =>
    request<{ members: CircleMemberDTO[] }>(
      `/api/members${includeAll ? '?includeAll=true' : ''}`
    ),
  removeMember: (userId: string) =>
    request<{ ok: boolean }>(`/api/members/${userId}`, { method: 'DELETE' }),
  blockMember: (userId: string) =>
    request<{ ok: boolean }>(`/api/members/${userId}/block`, { method: 'POST' }),
  unblockMember: (userId: string) =>
    request<{ ok: boolean }>(`/api/members/${userId}/unblock`, { method: 'POST' }),

  listConversations: () =>
    request<{ conversations: ConversationDTO[] }>('/api/conversations'),
  getOrCreateDirectConversation: (targetUserId: string) =>
    request<{ conversationId: string }>('/api/conversations/direct', {
      method: 'POST',
      body: JSON.stringify({ targetUserId }),
    }),
  listMessages: (conversationId: string, limit = 100) =>
    request<{ messages: MessageDTO[] }>(
      `/api/conversations/${conversationId}/messages?limit=${limit}`
    ),
  sendMessageHttp: (
    conversationId: string,
    content: string,
    clientMessageId?: string,
    options?: { messageType?: 'TEXT' | 'STICKER'; stickerId?: string }
  ) =>
    request<{ message: MessageDTO }>(`/api/conversations/${conversationId}/messages`, {
      method: 'POST',
      body: JSON.stringify({
        content,
        clientMessageId,
        messageType: options?.messageType ?? 'TEXT',
        stickerId: options?.stickerId,
      }),
    }),
  sendPhotoMessage: (
    conversationId: string,
    file: File,
    caption?: string,
    clientMessageId?: string
  ) => {
    const formData = new FormData();
    formData.append('photo', file);
    if (caption) formData.append('caption', caption);
    if (clientMessageId) formData.append('clientMessageId', clientMessageId);
    return request<{ message: MessageDTO }>(`/api/conversations/${conversationId}/photos`, {
      method: 'POST',
      body: formData,
    });
  },
  deleteMessage: (messageId: string) =>
    request<{ ok: boolean }>(`/api/messages/${messageId}`, { method: 'DELETE' }),
};

