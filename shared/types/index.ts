export type UserRole = 'HOST_ADMIN' | 'USER';
export type CircleMemberRole = 'ADMIN' | 'MEMBER';
export type MembershipStatus = 'ACTIVE' | 'REMOVED' | 'BLOCKED';
export type JoinRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type ConversationType = 'GROUP' | 'DIRECT';
export type MessageType = 'TEXT' | 'PHOTO' | 'STICKER';

export interface UserDTO {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  avatarColor: string;
  isOnline: boolean;
  lastSeenAt: string | null;
  createdAt: string;
}

export interface CircleDTO {
  id: string;
  name: string;
  description: string | null;
  maxMembers: number;
  memberCount: number;
  remainingSlots: number;
  groupConversationId: string | null;
  inviteCode?: string; // Only returned to Circle ADMIN
  createdAt: string;
}

export interface CircleMemberDTO {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  role: CircleMemberRole;
  status: MembershipStatus;
  avatarColor: string;
  isOnline: boolean;
  lastSeenAt: string | null;
  joinedAt: string | null;
}

export interface JoinRequestDTO {
  id: string;
  circleId: string;
  userId: string;
  username: string;
  displayName: string;
  avatarColor: string;
  status: JoinRequestStatus;
  note: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

export interface ConversationDTO {
  id: string;
  circleId: string;
  type: ConversationType;
  title: string | null;
  createdAt: string;
  updatedAt: string;
  participants: Array<{
    userId: string;
    username: string;
    displayName: string;
    avatarColor: string;
    isOnline: boolean;
  }>;
  lastMessage: MessageDTO | null;
}

export interface MessageAttachmentDTO {
  url: string;
  mimeType: string;
  size: number;
  name: string;
}

export interface MessageDTO {
  id: string;
  conversationId: string;
  senderId: string;
  senderUsername: string;
  senderDisplayName: string;
  senderAvatarColor: string;
  clientMessageId: string | null;
  messageType: MessageType;
  stickerId: string | null;
  content: string;
  attachment: MessageAttachmentDTO | null;
  deliveredCount: number;
  isDelivered: boolean;
  isDeleted: boolean;
  createdAt: string;
}

export interface AuthMeResponse {
  user: UserDTO;
  csrfToken: string;
  membership: {
    circleId: string;
    circleName: string;
    role: CircleMemberRole;
    status: MembershipStatus;
    groupConversationId: string | null;
  } | null;
  pendingRequest: {
    id: string;
    circleId: string;
    circleName: string;
    status: JoinRequestStatus;
    createdAt: string;
  } | null;
}

export interface NetworkInfoResponse {
  port: number;
  urls: string[];
  hostnames: string[];
}

export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
    details?: unknown[];
  };
}

