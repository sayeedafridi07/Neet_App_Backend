-- CreateEnum
CREATE TYPE "Exam" AS ENUM ('NEET', 'JEE');

-- CreateEnum
CREATE TYPE "Language" AS ENUM ('EN', 'GU', 'HI');

-- DropForeignKey
ALTER TABLE "AudioLecture" DROP CONSTRAINT "AudioLecture_chapterId_fkey";

-- DropForeignKey
ALTER TABLE "Chapter" DROP CONSTRAINT "Chapter_classId_fkey";

-- DropForeignKey
ALTER TABLE "Chapter" DROP CONSTRAINT "Chapter_subjectId_fkey";

-- DropForeignKey
ALTER TABLE "KeywordRevision" DROP CONSTRAINT "KeywordRevision_chapterId_fkey";

-- DropForeignKey
ALTER TABLE "Notification" DROP CONSTRAINT "Notification_userId_fkey";

-- DropForeignKey
ALTER TABLE "NotificationRead" DROP CONSTRAINT "NotificationRead_notificationId_fkey";

-- DropForeignKey
ALTER TABLE "NotificationRead" DROP CONSTRAINT "NotificationRead_userId_fkey";

-- DropForeignKey
ALTER TABLE "Payment" DROP CONSTRAINT "Payment_subscriptionId_fkey";

-- DropForeignKey
ALTER TABLE "Payment" DROP CONSTRAINT "Payment_userId_fkey";

-- DropForeignKey
ALTER TABLE "Question" DROP CONSTRAINT "Question_quizId_fkey";

-- DropForeignKey
ALTER TABLE "Quiz" DROP CONSTRAINT "Quiz_chapterId_fkey";

-- DropForeignKey
ALTER TABLE "QuizAttempt" DROP CONSTRAINT "QuizAttempt_quizId_fkey";

-- DropForeignKey
ALTER TABLE "QuizAttempt" DROP CONSTRAINT "QuizAttempt_userId_fkey";

-- DropForeignKey
ALTER TABLE "Subscription" DROP CONSTRAINT "Subscription_planId_fkey";

-- DropForeignKey
ALTER TABLE "Subscription" DROP CONSTRAINT "Subscription_userId_fkey";

-- DropForeignKey
ALTER TABLE "SupportTicket" DROP CONSTRAINT "SupportTicket_userId_fkey";

-- DropForeignKey
ALTER TABLE "UserDailyActivity" DROP CONSTRAINT "UserDailyActivity_userId_fkey";

-- DropIndex
DROP INDEX "AcademicClass_slug_key";

-- DropIndex
DROP INDEX "Notification_status_scheduledAt_idx";

-- DropIndex
DROP INDEX "Notification_topic_status_sentAt_idx";

-- DropIndex
DROP INDEX "Payment_status_idx";

-- DropIndex
DROP INDEX "Question_isActive_idx";

-- DropIndex
DROP INDEX "Quiz_isActive_idx";

-- DropIndex
DROP INDEX "Quiz_type_idx";

-- DropIndex
DROP INDEX "QuizAttempt_expiresAt_idx";

-- DropIndex
DROP INDEX "QuizAttempt_status_idx";

-- DropIndex
DROP INDEX "Subject_slug_key";

-- DropIndex
DROP INDEX "Subscription_expiresAt_idx";

-- DropIndex
DROP INDEX "Subscription_status_idx";

-- DropIndex
DROP INDEX "SubscriptionPlan_isActive_idx";

-- DropIndex
DROP INDEX "SupportTicket_status_createdAt_idx";

-- DropIndex
DROP INDEX "User_createdAt_idx";

-- DropIndex
DROP INDEX "User_fcmToken_key";

-- DropIndex
DROP INDEX "User_lastActiveAt_idx";

-- DropIndex
DROP INDEX "User_phone_key";

-- DropIndex
DROP INDEX "UserDailyActivity_date_idx";

-- AlterTable
ALTER TABLE "AcademicClass" ADD COLUMN     "appId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "AudioLecture" ADD COLUMN     "appId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Chapter" ADD COLUMN     "appId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "KeywordRevision" ADD COLUMN     "appId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Notification" ADD COLUMN     "appId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "NotificationRead" ADD COLUMN     "appId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "appId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Question" ADD COLUMN     "appId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Quiz" ADD COLUMN     "appId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "QuizAttempt" ADD COLUMN     "appId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Subject" ADD COLUMN     "appId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN     "appId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "SubscriptionPlan" ADD COLUMN     "appId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "SupportTicket" ADD COLUMN     "appId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "appId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "UserDailyActivity" ADD COLUMN     "appId" TEXT NOT NULL;

-- CreateTable
CREATE TABLE "App" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "exam" "Exam" NOT NULL,
    "language" "Language" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "App_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminAppAccess" (
    "adminId" TEXT NOT NULL,
    "appId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminAppAccess_pkey" PRIMARY KEY ("adminId","appId")
);

-- CreateIndex
CREATE UNIQUE INDEX "App_slug_key" ON "App"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "App_exam_language_key" ON "App"("exam", "language");

-- CreateIndex
CREATE INDEX "AdminAppAccess_appId_idx" ON "AdminAppAccess"("appId");

-- CreateIndex
CREATE UNIQUE INDEX "AcademicClass_id_appId_key" ON "AcademicClass"("id", "appId");

-- CreateIndex
CREATE UNIQUE INDEX "AcademicClass_appId_slug_key" ON "AcademicClass"("appId", "slug");

-- CreateIndex
CREATE INDEX "AudioLecture_appId_isActive_idx" ON "AudioLecture"("appId", "isActive");

-- CreateIndex
CREATE INDEX "Chapter_appId_idx" ON "Chapter"("appId");

-- CreateIndex
CREATE UNIQUE INDEX "Chapter_id_appId_key" ON "Chapter"("id", "appId");

-- CreateIndex
CREATE INDEX "KeywordRevision_appId_isActive_idx" ON "KeywordRevision"("appId", "isActive");

-- CreateIndex
CREATE INDEX "Notification_appId_topic_status_sentAt_idx" ON "Notification"("appId", "topic", "status", "sentAt");

-- CreateIndex
CREATE INDEX "Notification_appId_status_scheduledAt_idx" ON "Notification"("appId", "status", "scheduledAt");

-- CreateIndex
CREATE UNIQUE INDEX "Notification_id_appId_key" ON "Notification"("id", "appId");

-- CreateIndex
CREATE INDEX "NotificationRead_appId_idx" ON "NotificationRead"("appId");

-- CreateIndex
CREATE INDEX "Payment_appId_status_idx" ON "Payment"("appId", "status");

-- CreateIndex
CREATE INDEX "Question_appId_isActive_idx" ON "Question"("appId", "isActive");

-- CreateIndex
CREATE INDEX "Quiz_appId_type_idx" ON "Quiz"("appId", "type");

-- CreateIndex
CREATE INDEX "Quiz_appId_isActive_idx" ON "Quiz"("appId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "Quiz_id_appId_key" ON "Quiz"("id", "appId");

-- CreateIndex
CREATE INDEX "QuizAttempt_appId_status_idx" ON "QuizAttempt"("appId", "status");

-- CreateIndex
CREATE INDEX "QuizAttempt_appId_expiresAt_idx" ON "QuizAttempt"("appId", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Subject_id_appId_key" ON "Subject"("id", "appId");

-- CreateIndex
CREATE UNIQUE INDEX "Subject_appId_slug_key" ON "Subject"("appId", "slug");

-- CreateIndex
CREATE INDEX "Subscription_appId_status_idx" ON "Subscription"("appId", "status");

-- CreateIndex
CREATE INDEX "Subscription_appId_expiresAt_idx" ON "Subscription"("appId", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Subscription_id_appId_key" ON "Subscription"("id", "appId");

-- CreateIndex
CREATE INDEX "SubscriptionPlan_appId_isActive_idx" ON "SubscriptionPlan"("appId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "SubscriptionPlan_id_appId_key" ON "SubscriptionPlan"("id", "appId");

-- CreateIndex
CREATE INDEX "SupportTicket_appId_status_createdAt_idx" ON "SupportTicket"("appId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "User_appId_createdAt_idx" ON "User"("appId", "createdAt");

-- CreateIndex
CREATE INDEX "User_appId_lastActiveAt_idx" ON "User"("appId", "lastActiveAt");

-- CreateIndex
CREATE UNIQUE INDEX "User_id_appId_key" ON "User"("id", "appId");

-- CreateIndex
CREATE UNIQUE INDEX "User_appId_phone_key" ON "User"("appId", "phone");

-- CreateIndex
CREATE UNIQUE INDEX "User_appId_fcmToken_key" ON "User"("appId", "fcmToken");

-- CreateIndex
CREATE INDEX "UserDailyActivity_appId_date_idx" ON "UserDailyActivity"("appId", "date");

-- AddForeignKey
ALTER TABLE "AdminAppAccess" ADD CONSTRAINT "AdminAppAccess_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "Admin"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminAppAccess" ADD CONSTRAINT "AdminAppAccess_appId_fkey" FOREIGN KEY ("appId") REFERENCES "App"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_appId_fkey" FOREIGN KEY ("appId") REFERENCES "App"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserDailyActivity" ADD CONSTRAINT "UserDailyActivity_appId_fkey" FOREIGN KEY ("appId") REFERENCES "App"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserDailyActivity" ADD CONSTRAINT "UserDailyActivity_userId_appId_fkey" FOREIGN KEY ("userId", "appId") REFERENCES "User"("id", "appId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Subject" ADD CONSTRAINT "Subject_appId_fkey" FOREIGN KEY ("appId") REFERENCES "App"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AcademicClass" ADD CONSTRAINT "AcademicClass_appId_fkey" FOREIGN KEY ("appId") REFERENCES "App"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Chapter" ADD CONSTRAINT "Chapter_appId_fkey" FOREIGN KEY ("appId") REFERENCES "App"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Chapter" ADD CONSTRAINT "Chapter_classId_appId_fkey" FOREIGN KEY ("classId", "appId") REFERENCES "AcademicClass"("id", "appId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Chapter" ADD CONSTRAINT "Chapter_subjectId_appId_fkey" FOREIGN KEY ("subjectId", "appId") REFERENCES "Subject"("id", "appId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AudioLecture" ADD CONSTRAINT "AudioLecture_appId_fkey" FOREIGN KEY ("appId") REFERENCES "App"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AudioLecture" ADD CONSTRAINT "AudioLecture_chapterId_appId_fkey" FOREIGN KEY ("chapterId", "appId") REFERENCES "Chapter"("id", "appId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KeywordRevision" ADD CONSTRAINT "KeywordRevision_appId_fkey" FOREIGN KEY ("appId") REFERENCES "App"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KeywordRevision" ADD CONSTRAINT "KeywordRevision_chapterId_appId_fkey" FOREIGN KEY ("chapterId", "appId") REFERENCES "Chapter"("id", "appId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Quiz" ADD CONSTRAINT "Quiz_appId_fkey" FOREIGN KEY ("appId") REFERENCES "App"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Quiz" ADD CONSTRAINT "Quiz_chapterId_appId_fkey" FOREIGN KEY ("chapterId", "appId") REFERENCES "Chapter"("id", "appId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Question" ADD CONSTRAINT "Question_appId_fkey" FOREIGN KEY ("appId") REFERENCES "App"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Question" ADD CONSTRAINT "Question_quizId_appId_fkey" FOREIGN KEY ("quizId", "appId") REFERENCES "Quiz"("id", "appId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuizAttempt" ADD CONSTRAINT "QuizAttempt_appId_fkey" FOREIGN KEY ("appId") REFERENCES "App"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuizAttempt" ADD CONSTRAINT "QuizAttempt_quizId_appId_fkey" FOREIGN KEY ("quizId", "appId") REFERENCES "Quiz"("id", "appId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuizAttempt" ADD CONSTRAINT "QuizAttempt_userId_appId_fkey" FOREIGN KEY ("userId", "appId") REFERENCES "User"("id", "appId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionPlan" ADD CONSTRAINT "SubscriptionPlan_appId_fkey" FOREIGN KEY ("appId") REFERENCES "App"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_appId_fkey" FOREIGN KEY ("appId") REFERENCES "App"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_userId_appId_fkey" FOREIGN KEY ("userId", "appId") REFERENCES "User"("id", "appId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_planId_appId_fkey" FOREIGN KEY ("planId", "appId") REFERENCES "SubscriptionPlan"("id", "appId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_appId_fkey" FOREIGN KEY ("appId") REFERENCES "App"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_userId_appId_fkey" FOREIGN KEY ("userId", "appId") REFERENCES "User"("id", "appId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_subscriptionId_appId_fkey" FOREIGN KEY ("subscriptionId", "appId") REFERENCES "Subscription"("id", "appId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_appId_fkey" FOREIGN KEY ("appId") REFERENCES "App"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_userId_appId_fkey" FOREIGN KEY ("userId", "appId") REFERENCES "User"("id", "appId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_appId_fkey" FOREIGN KEY ("appId") REFERENCES "App"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_appId_fkey" FOREIGN KEY ("userId", "appId") REFERENCES "User"("id", "appId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationRead" ADD CONSTRAINT "NotificationRead_appId_fkey" FOREIGN KEY ("appId") REFERENCES "App"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationRead" ADD CONSTRAINT "NotificationRead_notificationId_appId_fkey" FOREIGN KEY ("notificationId", "appId") REFERENCES "Notification"("id", "appId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationRead" ADD CONSTRAINT "NotificationRead_userId_appId_fkey" FOREIGN KEY ("userId", "appId") REFERENCES "User"("id", "appId") ON DELETE CASCADE ON UPDATE CASCADE;

