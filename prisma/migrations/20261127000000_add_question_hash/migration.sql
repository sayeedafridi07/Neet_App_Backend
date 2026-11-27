-- Add as nullable, backfill, then enforce. Must match hashQuestion():
-- each part (question text, then option texts by "order") has whitespace
-- collapsed, is trimmed and lowercased; parts are joined with chr(31) and
-- the result is sha256-hashed to hex.
ALTER TABLE "Question" ADD COLUMN "questionHash" TEXT;

UPDATE "Question" q
SET "questionHash" = encode(
  sha256(convert_to(
    array_to_string(
      ARRAY[lower(btrim(regexp_replace(q."question", '\s+', ' ', 'g'), ' '))]
      || COALESCE((
        SELECT array_agg(
          lower(btrim(regexp_replace(COALESCE(o."text", ''), '\s+', ' ', 'g'), ' '))
          ORDER BY o."order"
        )
        FROM "QuestionOption" o
        WHERE o."questionId" = q."id"
      ), ARRAY[]::text[]),
      chr(31)
    ),
    'UTF8'
  )),
  'hex'
);

ALTER TABLE "Question" ALTER COLUMN "questionHash" SET NOT NULL;

-- Fails if a quiz already holds duplicate questions; clean those up first.
CREATE UNIQUE INDEX "Question_quizId_questionHash_key" ON "Question"("quizId", "questionHash");
