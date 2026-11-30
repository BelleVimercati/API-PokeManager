-- CreateEnum
CREATE TYPE "Role" AS ENUM ('TRAINER', 'GYM_LEADER', 'ADMIN');

-- AlterTable
ALTER TABLE "trainers" ADD COLUMN     "password_hash" VARCHAR(255),
ADD COLUMN     "role" "Role" NOT NULL DEFAULT 'TRAINER';

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "trainer_id" INTEGER NOT NULL,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_tokens_trainer_id_idx" ON "refresh_tokens"("trainer_id");

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_trainer_id_fkey" FOREIGN KEY ("trainer_id") REFERENCES "trainers"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- O login compara e-mails em minúsculas. Normaliza os já cadastrados, exceto
-- quando isso colidiria com outro registro (esses ficam como estão).
UPDATE "trainers" t SET "email" = LOWER(t."email")
WHERE t."email" <> LOWER(t."email")
  AND NOT EXISTS (
    SELECT 1 FROM "trainers" o
    WHERE o."id" <> t."id" AND LOWER(o."email") = LOWER(t."email")
  );
