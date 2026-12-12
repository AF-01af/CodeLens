ALTER TABLE "Assignment" ADD COLUMN "requiredReviews" INTEGER NOT NULL DEFAULT 1 CHECK ("requiredReviews" BETWEEN 1 AND 3);
CREATE TABLE "SubmissionRevision" (
  "submissionId" TEXT NOT NULL REFERENCES "Submission"("id") ON DELETE CASCADE,
  "version" INTEGER NOT NULL CHECK ("version" > 1),
  "code" TEXT NOT NULL,
  "note" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("submissionId", "version")
);
CREATE INDEX "ReviewPairing_assignmentId_reviewerId_idx" ON "ReviewPairing"("assignmentId", "reviewerId");
CREATE INDEX "CourseEnrollment_studentId_idx" ON "CourseEnrollment"("studentId");

CREATE TABLE "Notification" (
  "id" TEXT PRIMARY KEY, "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "assignmentId" TEXT NOT NULL REFERENCES "Assignment"("id") ON DELETE CASCADE,
  "message" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "readAt" TIMESTAMP(3)
);
CREATE INDEX "Notification_userId_createdAt_idx" ON "Notification"("userId", "createdAt");
