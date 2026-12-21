-- AlterTable
ALTER TABLE "KeywordRevision" DROP COLUMN "audioKey",
DROP COLUMN "duration",
ADD COLUMN "pageReference" TEXT;

-- A keyword needs a title, an image, or both
ALTER TABLE "KeywordRevision" ALTER COLUMN "title" DROP NOT NULL,
ALTER COLUMN "slug" DROP NOT NULL;
