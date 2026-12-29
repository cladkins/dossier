-- A public page per profile (1.17): what the user chose to show, the copy
-- visitors get, and its private links. Nothing is public until Publish.

-- CreateEnum
CREATE TYPE "PublicAccess" AS ENUM ('LINK', 'SEARCH', 'PRIVATE');

-- CreateTable
CREATE TABLE "PublicPage" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "access" "PublicAccess" NOT NULL DEFAULT 'LINK',
    "draft" JSONB NOT NULL DEFAULT '{}',
    "published" JSONB,
    "publishedPhoto" TEXT,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PublicPage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PublicLink" (
    "id" TEXT NOT NULL,
    "pageId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PublicLink_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PublicPage_profileId_key" ON "PublicPage"("profileId");

-- CreateIndex
CREATE UNIQUE INDEX "PublicPage_slug_key" ON "PublicPage"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "PublicLink_token_key" ON "PublicLink"("token");

-- CreateIndex
CREATE INDEX "PublicLink_pageId_idx" ON "PublicLink"("pageId");

-- AddForeignKey
ALTER TABLE "PublicPage" ADD CONSTRAINT "PublicPage_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicLink" ADD CONSTRAINT "PublicLink_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "PublicPage"("id") ON DELETE CASCADE ON UPDATE CASCADE;
