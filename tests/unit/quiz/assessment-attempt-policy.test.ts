import { describe, expect, it } from 'vitest';
import { decideAssessmentAttemptAcceptance } from '../../../src/modules/quiz/application/assessment-attempt-policy';

const minute = 60_000;
const hour = 60 * minute;
const fixedNow = new Date('2026-12-15T06:00:00.000Z');

describe('rolling assessment attempt policy', () => {
  it('allows the first submission and reports remaining accepted attempts', () => {
    expect(decideAssessmentAttemptAcceptance([], fixedNow)).toEqual({
      allowed: true,
      remainingAttempts: 5,
      retryAfterSeconds: 0,
    });
  });

  it('applies the 60-second cooldown and allows an attempt exactly at its boundary', () => {
    expect(decideAssessmentAttemptAcceptance([new Date(fixedNow.getTime() - 30_000)], fixedNow)).toEqual({
      allowed: false,
      remainingAttempts: 4,
      retryAfterSeconds: 30,
    });
    expect(decideAssessmentAttemptAcceptance([new Date(fixedNow.getTime() - minute)], fixedNow)).toEqual({
      allowed: true,
      remainingAttempts: 4,
      retryAfterSeconds: 0,
    });
  });

  it('allows a submission when the oldest accepted attempt is exactly outside the rolling 24-hour window', () => {
    const priorAttempts = [fixedNow.getTime() - 24 * hour, fixedNow.getTime() - 4 * minute].map(
      (time) => new Date(time),
    );
    expect(decideAssessmentAttemptAcceptance(priorAttempts, fixedNow)).toEqual({
      allowed: true,
      remainingAttempts: 4,
      retryAfterSeconds: 0,
    });
  });

  it('blocks after five accepted attempts until both the rolling window and cooldown permit another', () => {
    const priorAttempts = [
      new Date(fixedNow.getTime() - 10 * hour),
      new Date(fixedNow.getTime() - 8 * hour),
      new Date(fixedNow.getTime() - 6 * hour),
      new Date(fixedNow.getTime() - 4 * hour),
      new Date(fixedNow.getTime() - 30_000),
    ];
    expect(decideAssessmentAttemptAcceptance(priorAttempts, fixedNow)).toEqual({
      allowed: false,
      remainingAttempts: 0,
      retryAfterSeconds: 14 * 60 * 60,
    });
  });

  it('uses the later of the rolling-window and cooldown unlock times', () => {
    const priorAttempts = Array.from(
      { length: 5 },
      (_, index) => new Date(fixedNow.getTime() - 30_000 - index * 1_000),
    );
    expect(decideAssessmentAttemptAcceptance(priorAttempts, fixedNow)).toEqual({
      allowed: false,
      remainingAttempts: 0,
      retryAfterSeconds: 86_366,
    });
  });
});
