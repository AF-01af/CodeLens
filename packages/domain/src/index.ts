// Web-only domain logic: input validation schemas and database queries.
// Every query takes the current user's id first and is scoped by it.
export * from "./schemas";
export { DomainError, toApiError, type ApiError } from "./errors";
export { requireViewer, type Viewer } from "./users";
export { requireRole } from "./users";
export { getReviewHintCode } from "./reviews";
export { createAssignment, listAssignments, getAssignment } from "./assignments";
export { getSubmissionDraft, saveSubmissionDraft, createSubmission, listFeedbackCoverage, listSubmissions, listReviewCandidates, getSubmission } from "./submissions";
export { markFeedbackRead, releaseReview, createReview, startReview, updateReview, listReviews, listMyReviews, getReview } from "./reviews";
export { createCourse, listCourses, joinCourse, removeCourseStudent, listCourseStudents, rotateJoinCode } from "./courses";

export { saveGrade, getPublishedGrade, type PublishedGrade } from "./assessment";

export { assignPeerReviews } from "./allocate";
export { listRevisions, reviseSubmission } from "./revisions";

export { getNotifications, readNotifications } from "./notifications";
