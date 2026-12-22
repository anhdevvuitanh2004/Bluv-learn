import { z } from 'zod';
import { BOOK_MAX_LESSONS } from './domain/constants.ts';

export const supportedLocaleSchema = z.enum(['en', 'vi']);
export const optionSchema = z.object({ id: z.string().min(1), text: z.string().min(1) });
export const questionSchema = z
  .object({
    id: z.string().min(1),
    lessonId: z.string().min(1),
    type: z.enum(['knowledge', 'scenario']),
    prompt: z.string().min(1),
    options: z.array(optionSchema).length(4),
    correctOptionId: z.string().min(1),
    explanations: z.record(z.string(), z.string().min(1)),
  })
  .superRefine((question, ctx) => {
    const ids = question.options.map((option) => option.id);
    if (new Set(ids).size !== ids.length) ctx.addIssue({ code: 'custom', message: 'Option ids must be unique.' });
    if (!ids.includes(question.correctOptionId))
      ctx.addIssue({ code: 'custom', message: 'Correct option id must match an option.' });
    if (Object.keys(question.explanations).length !== 4 || ids.some((id) => !question.explanations[id])) {
      ctx.addIssue({ code: 'custom', message: 'Each option needs an explanation.' });
    }
  });

function duplicateQuestionIdIndexes(questions: Array<{ id: string }>) {
  const seen = new Set<string>();
  const duplicates: number[] = [];
  questions.forEach((question, index) => {
    if (seen.has(question.id)) duplicates.push(index);
    else seen.add(question.id);
  });
  return duplicates;
}

function addQuestionIdUniquenessIssues(
  questions: Array<{ id: string }>,
  ctx: { addIssue: (issue: { code: 'custom'; path: (string | number)[]; message: string }) => void },
) {
  for (const index of duplicateQuestionIdIndexes(questions)) {
    ctx.addIssue({
      code: 'custom',
      path: ['questions', index, 'id'],
      message: 'Question ids must be unique within an assessment.',
    });
  }
}

export const quizSchema = z
  .object({
    id: z.string().min(1),
    lessonId: z.string().min(1),
    questions: z.array(questionSchema).min(1),
  })
  .superRefine((quiz, ctx) => addQuestionIdUniquenessIssues(quiz.questions, ctx));
export const finalTestSchema = z
  .object({
    id: z.string().min(1),
    version: z.string().min(1),
    questions: z.array(questionSchema).length(20),
  })
  .superRefine((finalTest, ctx) => addQuestionIdUniquenessIssues(finalTest.questions, ctx));
export const bookManifestSchema = z.object({
  id: z.string().min(1),
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  order: z.number().int().positive(),
  level: z.enum(['beginner', 'intermediate', 'advanced']),
  prerequisites: z.array(z.string()),
  status: z.enum(['draft', 'published']),
  lessons: z
    .array(z.string().regex(/^\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/))
    .min(1)
    .max(BOOK_MAX_LESSONS)
    .refine((lessons) => new Set(lessons).size === lessons.length, 'Lesson ids must be unique.'),
});
export const bookSlugSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const lessonIdSchema = z.string().regex(/^\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const bookMetadataSchema = z.object({ title: z.string().min(1), description: z.string().min(1) });
export const lessonFrontmatterSchema = z.object({
  title: z.string().min(1),
  summary: z.string().min(1),
  level: z.enum(['beginner', 'intermediate', 'advanced']),
  estimatedMinutes: z.number().positive(),
  prerequisites: z.array(z.string()),
  tags: z.array(z.string()),
  lastVerified: z.string().date(),
  sources: z.array(z.string().url()),
  sourceHash: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
});
