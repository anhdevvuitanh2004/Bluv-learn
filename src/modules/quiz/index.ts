import 'server-only';

export {
  getAssessmentAttemptHistory,
  listCertificateFinalTestAttempts,
  startAssessmentSession,
  submitAssessmentSession,
} from './infrastructure/composition';
export type { AssessmentSubmissionResponse } from './application/assessment-service';
export { AssessmentServiceError } from './application/assessment-service';
