import type { Server as SocketIOServer } from 'socket.io';

let ioInstance: SocketIOServer | null = null;

export function setSocketIO(io: SocketIOServer): void {
  ioInstance = io;
}

export function getSocketIO(): SocketIOServer | null {
  return ioInstance;
}

export function emitToUser(userId: string, event: string, payload: unknown): void {
  ioInstance?.to(`user:${userId}`).emit(event, payload);
}

export function emitToCircle(circleId: string, event: string, payload: unknown): void {
  ioInstance?.to(`circle:${circleId}`).emit(event, payload);
}

export function emitToConversation(conversationId: string, event: string, payload: unknown): void {
  ioInstance?.to(`conversation:${conversationId}`).emit(event, payload);
}

export async function disconnectUserSockets(userId: string): Promise<void> {
  if (!ioInstance) return;
  const sockets = await ioInstance.in(`user:${userId}`).fetchSockets();
  for (const sock of sockets) {
    sock.disconnect(true);
  }
}

export async function disconnectSessionSockets(sessionId: string): Promise<void> {
  if (!ioInstance) return;
  const sockets = await ioInstance.in(`session:${sessionId}`).fetchSockets();
  for (const sock of sockets) {
    sock.disconnect(true);
  }
}

