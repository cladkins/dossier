-- A public page per profile (1.17): what the user chose to show, the copy
-- visitors get, and its private links. Nothing is public until Publish.
-- The JSON default is quoted by hand: unquoted, SQLite stores ''.

-- CreateTable
CREATE TABLE "PublicPage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "profileId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "access" TEXT NOT NULL DEFAULT 'LINK',
    "draft" JSONB NOT NULL DEFAULT '{}',
    "published" JSONB,
    "publishedPhoto" TEXT,
    "publishedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "PublicPage_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PublicLink" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "pageId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expiresAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PublicLink_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "PublicPage" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "PublicPage_profileId_key" ON "PublicPage"("profileId");

-- CreateIndex
CREATE UNIQUE INDEX "PublicPage_slug_key" ON "PublicPage"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "PublicLink_token_key" ON "PublicLink"("token");

-- CreateIndex
CREATE INDEX "PublicLink_pageId_idx" ON "PublicLink"("pageId");
