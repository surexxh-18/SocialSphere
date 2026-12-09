-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Circle" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "inviteCodeHash" TEXT NOT NULL,
    "inviteCodeCiphertext" TEXT NOT NULL,
    "inviteCodeIv" TEXT NOT NULL,
    "inviteCodeAuthTag" TEXT NOT NULL,
    "maxMembers" INTEGER NOT NULL DEFAULT 15,
    "createdById" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Circle_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Circle" ("createdAt", "createdById", "description", "id", "inviteCodeAuthTag", "inviteCodeCiphertext", "inviteCodeHash", "inviteCodeIv", "maxMembers", "name", "updatedAt") SELECT "createdAt", "createdById", "description", "id", "inviteCodeAuthTag", "inviteCodeCiphertext", "inviteCodeHash", "inviteCodeIv", "maxMembers", "name", "updatedAt" FROM "Circle";
DROP TABLE "Circle";
ALTER TABLE "new_Circle" RENAME TO "Circle";
CREATE UNIQUE INDEX "Circle_inviteCodeHash_key" ON "Circle"("inviteCodeHash");
CREATE TABLE "new_Message" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "conversationId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "clientMessageId" TEXT,
    "messageType" TEXT NOT NULL DEFAULT 'TEXT',
    "stickerId" TEXT,
    "ciphertext" TEXT NOT NULL,
    "iv" TEXT NOT NULL,
    "authTag" TEXT NOT NULL,
    "keyVersion" INTEGER NOT NULL DEFAULT 1,
    "attachmentKey" TEXT,
    "attachmentMime" TEXT,
    "attachmentSize" INTEGER,
    "attachmentName" TEXT,
    "deletedAt" DATETIME,
    "deletedById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Message_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Message_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Message" ("attachmentKey", "attachmentMime", "attachmentName", "attachmentSize", "authTag", "ciphertext", "clientMessageId", "conversationId", "createdAt", "deletedAt", "deletedById", "id", "iv", "keyVersion", "senderId") SELECT "attachmentKey", "attachmentMime", "attachmentName", "attachmentSize", "authTag", "ciphertext", "clientMessageId", "conversationId", "createdAt", "deletedAt", "deletedById", "id", "iv", "keyVersion", "senderId" FROM "Message";
DROP TABLE "Message";
ALTER TABLE "new_Message" RENAME TO "Message";
CREATE INDEX "Message_conversationId_createdAt_idx" ON "Message"("conversationId", "createdAt");
CREATE UNIQUE INDEX "Message_senderId_clientMessageId_key" ON "Message"("senderId", "clientMessageId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
