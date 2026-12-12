ALTER TABLE "Assignment" ADD COLUMN rubric JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "Grade" ADD COLUMN scores JSONB NOT NULL DEFAULT '[]';
CREATE TABLE "GradePublication" (
  id TEXT PRIMARY KEY, "gradeId" TEXT NOT NULL REFERENCES "Grade"(id),
  result JSONB NOT NULL, "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "GradePublication_gradeId_publishedAt_idx" ON "GradePublication"("gradeId","publishedAt");
