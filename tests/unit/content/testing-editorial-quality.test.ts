import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

type AssessmentQuestion = {
  id: string;
  prompt: string;
  options: Array<{ id: string; text: string }>;
  correctOptionId: string;
  explanations: Record<string, string>;
};

type Assessment = { questions: AssessmentQuestion[] };

const bookRoot = resolve(process.cwd(), 'content/books/testing');
const labLessons = [
  '01-the-value-of-feedback',
  '03-unit-tests',
  '04-integration-tests',
  '05-fixtures-test-doubles-and-determinism',
  '06-e2e-journeys-localization-and-accessibility',
  '07-weak-or-flaky-tests-and-ci-diagnosis',
];

function readLesson(locale: 'en' | 'vi', slug: string): string {
  return readFileSync(resolve(bookRoot, locale, 'lessons', `${slug}.mdx`), 'utf8');
}

function readAssessment(locale: 'en' | 'vi', relativePath: string): Assessment {
  return JSON.parse(readFileSync(resolve(bookRoot, locale, relativePath), 'utf8')) as Assessment;
}

function findQuestion(assessment: Assessment, id: string): AssessmentQuestion {
  const question = assessment.questions.find((candidate) => candidate.id === id);
  if (!question) throw new Error(`Missing Testing assessment question ${id}.`);
  return question;
}

function expectDistinctWrongFeedback(question: AssessmentQuestion, context: string): void {
  const wrongFeedback = question.options
    .filter((option) => option.id !== question.correctOptionId)
    .map((option) => question.explanations[option.id]);

  expect(wrongFeedback, context).toHaveLength(3);
  expect(new Set(wrongFeedback).size, `${context}: distinct feedback`).toBe(3);
  for (const explanation of wrongFeedback) {
    expect(explanation, `${context}: actionable feedback`).toMatch(/\S.{24,}/);
    expect(explanation, `${context}: no generic grouped feedback`).not.toMatch(
      /the other options|the remaining choices|các lựa chọn còn lại|các phương án còn lại/i,
    );
  }
}

describe('Testing book editorial regressions', () => {
  it('gives every wrong option specific feedback across all EN and VI assessments', () => {
    const issues: string[] = [];
    const groupedFeedback =
      /\b(?:these|the other|remaining)\s+(?:choices?|options?|claims?|actions?|outcomes?|values?|alternatives?|signals?)\b|các\s+(?:lựa chọn|phương án|khẳng định|hành động|kết quả|giá trị|tín hiệu)\s+này\b|mỗi\s+(?:lựa chọn|phương án)\b/i;

    for (const locale of ['en', 'vi'] as const) {
      const assessmentPaths = [
        ...readdirSync(resolve(bookRoot, locale, 'quizzes'))
          .filter((file) => file.endsWith('.json'))
          .sort()
          .map((file) => `quizzes/${file}`),
        'final-test.json',
      ];

      for (const relativePath of assessmentPaths) {
        const assessment = readAssessment(locale, relativePath);
        for (const question of assessment.questions) {
          const wrongFeedback = question.options
            .filter((option) => option.id !== question.correctOptionId)
            .map((option) => question.explanations[option.id] ?? '');
          const context = `${locale}/${relativePath}:${question.id}`;

          if (wrongFeedback.length !== 3 || new Set(wrongFeedback).size !== 3) {
            issues.push(`${context}: each distractor needs its own explanation`);
          }
          if (wrongFeedback.some((explanation) => !/\S.{24,}/.test(explanation))) {
            issues.push(`${context}: each distractor needs a substantive explanation`);
          }
          if (wrongFeedback.some((explanation) => groupedFeedback.test(explanation))) {
            issues.push(`${context}: grouped feedback is not option-specific`);
          }
        }
      }
    }

    expect(issues).toEqual([]);
  });

  it('supplies complete paper-lab inputs and checkable outputs in both locales', () => {
    for (const locale of ['en', 'vi'] as const) {
      for (const slug of labLessons) {
        const lesson = readLesson(locale, slug);

        expect(lesson, `${locale}/${slug}: explicit paper-lab framing`).toMatch(
          locale === 'en' ? /paper lab.*no environment required/i : /bài thực hành giấy.*không cần môi trường/i,
        );
        expect(lesson, `${locale}/${slug}: complete input marker`).toMatch(
          locale === 'en' ? /complete starting input/i : /đầu vào đầy đủ/i,
        );
        expect(lesson, `${locale}/${slug}: checkable output marker`).toMatch(
          locale === 'en' ? /checkable output/i : /kết quả có thể kiểm tra/i,
        );
        expect(lesson, `${locale}/${slug}: no unavailable lab assets`).not.toMatch(
          /(?:supplied|provided) (?:scaffold|fixture|bundle|harness)|\.?\/scoring|gói CI được cung cấp|scaffold được cung cấp|fixture được cung cấp|harness.*được cung cấp/i,
        );

        const links = [...lesson.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)].map((match) => match[1]!);
        expect(
          links.every((target) => target.startsWith('https://') || target.startsWith('#')),
          `${locale}/${slug}: learner-accessible link targets`,
        ).toBe(true);
      }
    }
  });

  it('states the complete attempt rule and its expiry boundary in both locales', () => {
    for (const locale of ['en', 'vi'] as const) {
      const lesson = readLesson(locale, '02-requirements-to-cases-and-boundaries');
      const question = findQuestion(readAssessment(locale, 'final-test.json'), 'testing-final-q04');
      const policyText = `${lesson}\n${question.prompt}\n${question.options.map((option) => option.text).join('\n')}`;

      expect(policyText).toMatch(locale === 'en' ? /five accepted submissions/i : /năm lần nộp được chấp nhận/i);
      expect(policyText).toMatch(
        locale === 'en'
          ? /per assessment and immutable content version/i
          : /mỗi assessment và phiên bản nội dung bất biến/i,
      );
      expect(policyText).toMatch(locale === 'en' ? /rolling 24-hour window/i : /cửa sổ trượt 24 giờ/i);
      expect(policyText).toMatch(/60.?second cooldown|cooldown 60 giây/i);
      expect(policyText).toMatch(
        locale === 'en' ? /rejected submissions do not consume/i : /lần nộp bị từ chối không tiêu tốn/i,
      );
      expect(policyText).toMatch(/59.*60.*61/s);
      expect(policyText).toMatch(/23:59:59\.999/);
      expect(policyText).toMatch(/24:00:00\.000/);
      expect(lesson).toMatch(
        locale === 'en' ? /at exactly 24 hours.*outside the window/i : /đúng 24 giờ.*nằm ngoài cửa sổ/i,
      );

      expectDistinctWrongFeedback(question, `${locale}/final-test:${question.id}`);
    }
  });

  it('uses the explicit no-prerequisite sentinel for lesson 01', () => {
    for (const locale of ['en', 'vi'] as const) {
      expect(readLesson(locale, '01-the-value-of-feedback')).toMatch(/^prerequisites: \["none"\]$/m);
    }
  });

  it('gives each integration-quiz and timer-final-test distractor specific feedback', () => {
    for (const locale of ['en', 'vi'] as const) {
      const integrationQuiz = readAssessment(locale, 'quizzes/04-integration-tests.json');
      for (const question of integrationQuiz.questions) {
        expectDistinctWrongFeedback(question, `${locale}/integration-quiz:${question.id}`);
      }

      const finalTest = readAssessment(locale, 'final-test.json');
      expectDistinctWrongFeedback(
        findQuestion(finalTest, 'testing-final-q15'),
        `${locale}/final-test:testing-final-q15`,
      );
    }
  });

  it('uses the localized completion-control label consistently in Vietnamese lesson 01', () => {
    const lesson = readLesson('vi', '01-the-value-of-feedback');

    expect(lesson).toContain('Đánh dấu hoàn thành');
    expect(lesson).not.toContain('Mark complete');
  });

  it('uses one Vietnamese completion-control label across the lesson 06 fixture', () => {
    const lesson01 = readLesson('vi', '01-the-value-of-feedback');
    const lesson06 = readLesson('vi', '06-e2e-journeys-localization-and-accessibility');

    expect(lesson01).toContain('Đánh dấu hoàn thành');
    expect(lesson06).toContain('nút `Đánh dấu hoàn thành`');
    expect(lesson06).not.toContain('Hoàn tất bài học');
  });

  it('summarizes the WCAG keyboard criterion and its movement-path exception in both locales', () => {
    const english = readLesson('en', '06-e2e-journeys-localization-and-accessibility');
    const vietnamese = readLesson('vi', '06-e2e-journeys-localization-and-accessibility');

    expect(english).toMatch(/without specific timing for individual keystrokes/i);
    expect(english).toMatch(
      /except where the underlying function requires input that depends on the path of movement rather than only its start and end points/i,
    );
    expect(vietnamese).toContain('không cần định thời điểm cụ thể cho từng lần bấm phím');
    expect(vietnamese).toContain(
      'trừ trường hợp chức năng cơ bản đòi hỏi đầu vào phụ thuộc vào đường di chuyển chứ không chỉ điểm bắt đầu và kết thúc',
    );
  });

  it('uses a consistent software-component term in the reported Vietnamese examples', () => {
    const unitLesson = readLesson('vi', '03-unit-tests');
    const fixtureLesson = readLesson('vi', '05-fixtures-test-doubles-and-determinism');
    const integrationQuiz = readAssessment('vi', 'quizzes/04-integration-tests.json');
    const integrationQuestion = findQuestion(integrationQuiz, 'testing-04-q01');
    const finalTest = readAssessment('vi', 'final-test.json');
    const finalQuestion = findQuestion(finalTest, 'testing-final-q13');
    const reportedCopy = [
      unitLesson,
      fixtureLesson,
      integrationQuestion.prompt,
      ...integrationQuestion.options.map((option) => option.text),
      ...Object.values(integrationQuestion.explanations),
      finalQuestion.prompt,
      ...finalQuestion.options.map((option) => option.text),
      ...Object.values(finalQuestion.explanations),
    ].join('\n');

    expect(reportedCopy).toContain('thành phần cộng tác');
    expect(reportedCopy).not.toMatch(/cộng tác viên/i);
  });

  it('identifies lesson 07 input as the synthetic paper CI record', () => {
    const lesson = readLesson('vi', '07-weak-or-flaky-tests-and-ci-diagnosis');

    expect(lesson).toContain('hồ sơ CI giả lập ở trên');
    expect(lesson).not.toContain('gói CI chính xác này');
  });
});
