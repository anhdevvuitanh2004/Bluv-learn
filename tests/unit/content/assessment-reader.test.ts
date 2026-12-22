import { describe, expect, it, vi } from 'vitest';
import type { Pool } from 'pg';
import { createPostgresAssessmentReader } from '../../../src/modules/content/infrastructure/assessment-repository';

function row(locale: 'en' | 'vi', optionId: string, index: number) {
  return {
    assessment_id: 'keys-quiz',
    assessment_kind: 'lesson_quiz' as const,
    book_id: 'database',
    content_version_id: 'b8bc4c4b-1f12-4a25-913e-cb77d4185d61',
    lesson_id: '02-modeling-keys-and-constraints',
    question_id: 'q-01',
    question_type: 'knowledge' as const,
    prompt: locale === 'en' ? 'Choose the key.' : 'Chọn khóa.',
    option_id: optionId,
    option_text: `${locale} option ${index}`,
    is_correct: optionId === 'option-b',
    explanation: `${locale} explanation ${index}`,
  };
}

describe('content-owned synchronized assessment reader', () => {
  it('returns only the requested locale and server-side key from the current published version', async () => {
    const query = vi.fn(async (statement: string, values?: readonly unknown[]) => {
      expect(statement).toContain("b.status = 'published'");
      expect(values).toEqual(['keys-quiz', 'vi']);
      return { rows: ['option-a', 'option-b', 'option-c', 'option-d'].map((id, i) => row('vi', id, i)) };
    });
    const reader = createPostgresAssessmentReader({ query } as unknown as Pool);

    await expect(reader.getCurrentPublishedAssessment('keys-quiz', 'vi')).resolves.toEqual({
      id: 'keys-quiz',
      kind: 'lesson_quiz',
      bookId: 'database',
      contentVersionId: 'b8bc4c4b-1f12-4a25-913e-cb77d4185d61',
      lessonId: '02-modeling-keys-and-constraints',
      questions: [
        {
          id: 'q-01',
          lessonId: '02-modeling-keys-and-constraints',
          type: 'knowledge',
          prompt: 'Chọn khóa.',
          correctOptionId: 'option-b',
          options: [
            { id: 'option-a', text: 'vi option 0', explanation: 'vi explanation 0' },
            { id: 'option-b', text: 'vi option 1', explanation: 'vi explanation 1' },
            { id: 'option-c', text: 'vi option 2', explanation: 'vi explanation 2' },
            { id: 'option-d', text: 'vi option 3', explanation: 'vi explanation 3' },
          ],
        },
      ],
    });
    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0]?.[0]).toContain('order by current_cv.version desc limit 1');
  });

  it('resolves an immutable submitted version without selecting a newer version', async () => {
    const query = vi.fn(async (statement: string, values?: readonly unknown[]) => {
      expect(statement).toContain('qv.content_version_id = $3');
      expect(values).toEqual(['keys-quiz', 'lesson_quiz', 'b8bc4c4b-1f12-4a25-913e-cb77d4185d61', 'en']);
      return { rows: [] };
    });
    const reader = createPostgresAssessmentReader({ query } as unknown as Pool);

    await expect(
      reader.getPublishedAssessmentVersion(
        {
          assessmentId: 'keys-quiz',
          kind: 'lesson_quiz',
          contentVersionId: 'b8bc4c4b-1f12-4a25-913e-cb77d4185d61',
        },
        'en',
      ),
    ).resolves.toBeNull();
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('fails closed when synchronized options do not contain one correct choice', async () => {
    const query = vi.fn(async (statement: string, values?: readonly unknown[]) => {
      expect(statement).toContain("b.status = 'published'");
      expect(values).toEqual(['keys-quiz', 'en']);
      return {
        rows: ['option-a', 'option-b', 'option-c'].map((id, i) => ({
          ...row('en', id, i),
          is_correct: id === 'option-a',
        })),
      };
    });
    const reader = createPostgresAssessmentReader({ query } as unknown as Pool);

    await expect(reader.getCurrentPublishedAssessment('keys-quiz', 'en')).rejects.toThrow(
      'content_assessment_options_invalid',
    );
  });

  it('resolves only one final assessment from the current published book version', async () => {
    const query = vi.fn(async (statement: string, values?: readonly unknown[]) => {
      expect(statement).toContain("b.status = 'published'");
      expect(statement).toContain("qv.assessment_kind = 'book_final'");
      expect(statement).toContain('current_cv.version desc limit 1');
      expect(statement).toContain('limit 2');
      expect(values).toEqual(['approved-book']);
      return { rows: [{ assessment_id: 'approved-book-final' }] };
    });
    const reader = createPostgresAssessmentReader({ query } as unknown as Pool);

    await expect(reader.getCurrentPublishedFinalTestId('approved-book')).resolves.toBe('approved-book-final');
    expect(query).toHaveBeenCalledOnce();
  });

  it('returns no final assessment when the current published version has none', async () => {
    const query = vi.fn(async () => ({ rows: [] }));
    const reader = createPostgresAssessmentReader({ query } as unknown as Pool);

    await expect(reader.getCurrentPublishedFinalTestId('approved-book')).resolves.toBeNull();
  });

  it('fails closed when multiple final assessment identities exist for the current version', async () => {
    const query = vi.fn(async () => ({ rows: [{ assessment_id: 'final-a' }, { assessment_id: 'final-b' }] }));
    const reader = createPostgresAssessmentReader({ query } as unknown as Pool);

    await expect(reader.getCurrentPublishedFinalTestId('approved-book')).rejects.toThrow(
      'content_book_final_identity_inconsistent',
    );
  });
});
