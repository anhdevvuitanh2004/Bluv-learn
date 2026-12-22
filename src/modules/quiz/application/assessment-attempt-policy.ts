export const MAX_ACCEPTED_ASSESSMENT_ATTEMPTS = 5;
export const ASSESSMENT_ATTEMPT_WINDOW_MILLISECONDS = 24 * 60 * 60 * 1_000;
export const ASSESSMENT_ATTEMPT_COOLDOWN_MILLISECONDS = 60 * 1_000;

export type AssessmentAttemptDecision = {
  allowed: boolean;
  remainingAttempts: number;
  retryAfterSeconds: number;
};

export function decideAssessmentAttemptAcceptance(
  acceptedSubmissionTimes: readonly Date[],
  now: Date,
): AssessmentAttemptDecision {
  const nowMilliseconds = now.getTime();
  if (!Number.isFinite(nowMilliseconds)) throw new TypeError('assessment_attempt_clock_invalid');
  const cutoff = nowMilliseconds - ASSESSMENT_ATTEMPT_WINDOW_MILLISECONDS;
  const recent = acceptedSubmissionTimes
    .map((submittedAt) => {
      const time = submittedAt.getTime();
      if (!Number.isFinite(time)) throw new TypeError('assessment_attempt_timestamp_invalid');
      return time;
    })
    .filter((time) => time > cutoff)
    .sort((left, right) => left - right);
  const remainingAttempts = Math.max(0, MAX_ACCEPTED_ASSESSMENT_ATTEMPTS - recent.length);
  const latestSubmission = recent.at(-1);
  const cooldownUnlock =
    latestSubmission === undefined ? nowMilliseconds : latestSubmission + ASSESSMENT_ATTEMPT_COOLDOWN_MILLISECONDS;

  if (recent.length >= MAX_ACCEPTED_ASSESSMENT_ATTEMPTS) {
    const windowUnlock = recent[0]! + ASSESSMENT_ATTEMPT_WINDOW_MILLISECONDS;
    return {
      allowed: false,
      remainingAttempts: 0,
      retryAfterSeconds: secondsUntil(Math.max(windowUnlock, cooldownUnlock), nowMilliseconds),
    };
  }
  if (cooldownUnlock > nowMilliseconds) {
    return {
      allowed: false,
      remainingAttempts,
      retryAfterSeconds: secondsUntil(cooldownUnlock, nowMilliseconds),
    };
  }
  return { allowed: true, remainingAttempts, retryAfterSeconds: 0 };
}

function secondsUntil(unlockAt: number, now: number): number {
  return Math.max(0, Math.ceil((unlockAt - now) / 1_000));
}
