CREATE TABLE "SubmissionDraft" (
  "assignmentId" TEXT NOT NULL REFERENCES "Assignment"(id),
  "userId" TEXT NOT NULL REFERENCES "User"(id),
  code TEXT NOT NULL, language TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("assignmentId","userId")
);
ALTER TABLE "Submission" ADD COLUMN language TEXT;
ALTER TABLE "Review" ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;
CREATE TABLE "LineComment" (
  id TEXT PRIMARY KEY, "reviewId" TEXT NOT NULL REFERENCES "Review"(id) ON DELETE CASCADE,
  "startLine" INTEGER NOT NULL CHECK ("startLine" > 0),
  "endLine" INTEGER NOT NULL CHECK ("endLine" >= "startLine"), body TEXT NOT NULL
);
CREATE INDEX "LineComment_reviewId_idx" ON "LineComment"("reviewId");
