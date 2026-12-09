import { PrismaClient } from '@prisma/client';

export const prisma = new PrismaClient();

export async function initDatabase(): Promise<void> {
  await prisma.$connect();
  await prisma.$queryRawUnsafe('PRAGMA journal_mode = WAL;');
  await prisma.$queryRawUnsafe('PRAGMA foreign_keys = ON;');
  await prisma.$queryRawUnsafe('PRAGMA busy_timeout = 5000;');
  // On server boot, reset any stale online flags from a previous run
  await prisma.user.updateMany({
    where: { isOnline: true },
    data: { isOnline: false },
  });
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
}

