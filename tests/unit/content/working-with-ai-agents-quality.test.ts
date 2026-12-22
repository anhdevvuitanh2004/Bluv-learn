import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { lessonFrontmatterSchema } from '../../../src/modules/content/schemas';

type AssessmentQuestion = {
  id: string;
  options: Array<{ id: string }>;
  correctOptionId: string;
  explanations: Record<string, string>;
};

type Assessment = { questions: AssessmentQuestion[] };

const bookRoot = resolve(process.cwd(), 'content/books/working-with-ai-agents');

function readAssessment(locale: 'en' | 'vi', relativePath: string): Assessment {
  return JSON.parse(readFileSync(resolve(bookRoot, locale, relativePath), 'utf8')) as Assessment;
}

function readLesson(locale: 'en' | 'vi', slug: string): string {
  return readFileSync(resolve(bookRoot, locale, 'lessons', `${slug}.mdx`), 'utf8');
}

function readSection(lesson: string, sectionId: string): string {
  const startMarker = `<h2 id="${sectionId}">`;
  const start = lesson.indexOf(startMarker);
  if (start === -1) return '';
  const contentStart = lesson.indexOf('\n', start) + 1;
  const nextSection = lesson.indexOf('<h2 ', contentStart);
  return lesson.slice(contentStart, nextSection === -1 ? undefined : nextSection);
}

function readFrontmatterArray(lesson: string, name: string): unknown {
  const frontmatter = lesson.match(/^---\n([\s\S]*?)\n---/m)?.[1];
  const raw = frontmatter?.match(new RegExp(`^${name}: (\\[[^\\n]*\\])$`, 'm'))?.[1];
  return raw === undefined ? undefined : (JSON.parse(raw) as unknown);
}

describe('Working with AI Agents book quality regressions', () => {
  it('gives each incorrect assessment option its own explanation in both locales', () => {
    for (const locale of ['en', 'vi'] as const) {
      const assessmentPaths = [
        ...Array.from({ length: 8 }, (_, index) => {
          const number = String(index + 1).padStart(2, '0');
          const slugs = [
            'capabilities-and-limits',
            'context-and-task-specifications',
            'plans-and-acceptance-criteria',
            'repository-instructions-and-least-privilege',
            'delegation-and-parallel-boundaries',
            'verification-tests-and-diff-review',
            'untrusted-input-prompt-injection-and-sensitive-data',
            'debugging-and-evidence-handoff',
          ];
          return `quizzes/${number}-${slugs[index]}.json`;
        }),
        'final-test.json',
      ];

      for (const relativePath of assessmentPaths) {
        const assessment = readAssessment(locale, relativePath);
        for (const question of assessment.questions) {
          const wrongExplanations = question.options
            .filter((option) => option.id !== question.correctOptionId)
            .map((option) => question.explanations[option.id]);

          expect(wrongExplanations, `${locale}/${relativePath}:${question.id}`).toHaveLength(3);
          expect(
            new Set(wrongExplanations).size,
            `${locale}/${relativePath}:${question.id} distinct explanations`,
          ).toBe(3);
          expect(
            wrongExplanations.join('\n'),
            `${locale}/${relativePath}:${question.id} option-specific wording`,
          ).not.toMatch(/the remaining choices|the other options|các lựa chọn còn lại|các phương án còn lại/i);
        }
      }
    }
  });

  it('provides self-contained paper fixtures and checkable outcomes for lessons 06 and 08', () => {
    const lesson06 = '06-verification-tests-and-diff-review';
    const lesson08 = '08-debugging-and-evidence-handoff';

    for (const locale of ['en', 'vi'] as const) {
      const verifyLesson = readLesson(locale, lesson06);
      const debugLesson = readLesson(locale, lesson08);

      expect(verifyLesson, `${locale}/${lesson06} paper exercise framing`).toMatch(
        locale === 'en' ? /paper exercise.*synthetic/i : /bài tập trên giấy.*giả lập/i,
      );
      expect(verifyLesson).toContain('src/progress.ts');
      expect(verifyLesson).toContain('tests/progress.test.ts');
      expect(verifyLesson).toContain('notes.txt');
      expect(verifyLesson).toContain('pnpm exec vitest run tests/progress.test.ts');
      expect(verifyLesson).toMatch(/3 tests passed|3 test đã qua/i);
      expect(verifyLesson).toMatch(/full-suite claim remains unverified|tuyên bố full suite.*chưa xác minh/i);

      expect(debugLesson, `${locale}/${lesson08} paper exercise framing`).toMatch(
        locale === 'en' ? /paper exercise.*synthetic/i : /bài tập trên giấy.*giả lập/i,
      );
      expect(debugLesson).toContain('pnpm exec vitest run tests/retry-window.test.ts');
      expect(debugLesson).toMatch(/59[.,]999/);
      expect(debugLesson).toMatch(/60[.,]000/);
      expect(debugLesson).toMatch(/60[.,]001/);
      expect(debugLesson).toMatch(/Expected: true|Mong đợi: true/i);
      expect(debugLesson).toMatch(/Received: false|Thực tế: false/i);
      expect(debugLesson).toMatch(/\[FAKE-CREDENTIAL-MARKER\]/);
      expect(debugLesson).toMatch(/do not copy it into the handoff|không chép nó vào bàn giao/i);
    }
  });

  it('uses the explicit no-prerequisite sentinel accepted by lesson frontmatter validation', () => {
    for (const locale of ['en', 'vi'] as const) {
      const lesson = readLesson(locale, '01-capabilities-and-limits');
      const prerequisites = readFrontmatterArray(lesson, 'prerequisites');

      expect(prerequisites, `${locale} lesson 01 prerequisites`).toEqual(['none']);
      expect(
        lessonFrontmatterSchema.shape.prerequisites.safeParse(prerequisites).success,
        `${locale} lesson 01 prerequisite sentinel schema validation`,
      ).toBe(true);
    }
  });

  it('provides lesson 03 with a complete fixed import-planning task card in both locales', () => {
    const expectedPathsAndTools = [
      'src/import/progress.ts',
      'tests/import/progress.test.ts',
      'docs/import-contract.md',
      'notes/progress-import-plan.md',
      '`cat`',
      '`rg`',
      '`git diff -- notes/progress-import-plan.md`',
      '`pnpm exec vitest run tests/import/progress.test.ts`',
      '`import-17`',
      '`lesson-01`',
      '`lesson-02`',
    ];

    for (const locale of ['en', 'vi'] as const) {
      const lesson = readLesson(locale, '03-plans-and-acceptance-criteria');
      const practice = readSection(lesson, 'guided-practice');
      const result = readSection(lesson, 'checkable-result');

      for (const item of expectedPathsAndTools) {
        expect(practice, `${locale} lesson 03 task card includes ${item}`).toContain(item);
      }
      expect(practice, `${locale} lesson 03 has two separately identified clauses`).toMatch(/AC-1[\s\S]*AC-2/);
      expect(practice, `${locale} lesson 03 includes the same-payload replay clause`).toMatch(
        locale === 'en'
          ? /idempotency key[\s\S]*import-17[\s\S]*same payload[\s\S]*replayed/i
          : /khóa idempotency[\s\S]*import-17[\s\S]*cùng payload[\s\S]*replayed/i,
      );
      expect(practice, `${locale} lesson 03 includes the changed-payload conflict clause`).toMatch(
        locale === 'en'
          ? /import-17[\s\S]*repeating that key with a changed payload[\s\S]*conflict[\s\S]*lesson-01[\s\S]*lesson-02/i
          : /import-17[\s\S]*khóa đó với payload đã đổi[\s\S]*conflict[\s\S]*lesson-01[\s\S]*lesson-02/i,
      );
      expect(practice, `${locale} lesson 03 leaves malformed-row handling unresolved`).toMatch(
        locale === 'en'
          ? /malformed CSV rows[\s\S]*(?:reject the whole import|reject every row)[\s\S]*(?:skip|ignore)/i
          : /dòng CSV sai định dạng[\s\S]*từ chối toàn bộ import[\s\S]*bỏ qua/i,
      );
      expect(practice, `${locale} lesson 03 has an ordered sample plan and checklist`).toMatch(
        locale === 'en' ? /sample ordered plan[\s\S]*checklist/i : /kế hoạch mẫu theo thứ tự[\s\S]*checklist/i,
      );
      expect(practice, `${locale} lesson 03 prohibits implementation during the paper exercise`).toMatch(
        locale === 'en' ? /do not edit application files/i : /không sửa file ứng dụng/i,
      );
      expect(result, `${locale} lesson 03 pass criteria use the supplied facts`).toMatch(
        locale === 'en'
          ? /same key and payload[\s\S]*replay[\s\S]*changed payload under the same key[\s\S]*conflict[\s\S]*malformed-row handling[\s\S]*remains unresolved/i
          : /cùng khóa và payload[\s\S]*replay[\s\S]*payload đã đổi với cùng khóa[\s\S]*conflict[\s\S]*cách xử lý dòng lỗi[\s\S]*vẫn là câu hỏi/i,
      );
    }
  });

  it('provides lesson 05 with a complete feature fixture, a planted cycle, and integration evidence', () => {
    const expectedInventory = [
      'src/modules/bookmarks/contracts.ts',
      'src/modules/bookmarks/api.ts',
      'src/components/bookmark-button.tsx',
      'tests/bookmarks-flow.test.ts',
      '`BookmarkCommand`',
      '`BookmarkResult`',
      '`lessonId`',
      '`saved`',
    ];

    for (const locale of ['en', 'vi'] as const) {
      const lesson = readLesson(locale, '05-delegation-and-parallel-boundaries');
      const practice = readSection(lesson, 'guided-practice');

      for (const item of expectedInventory) {
        expect(practice, `${locale} lesson 05 inventory includes ${item}`).toContain(item);
      }
      expect(practice, `${locale} lesson 05 states the complete bookmark feature brief`).toMatch(
        locale === 'en'
          ? /signed-in learner[\s\S]*save or remove[\s\S]*current lesson[\s\S]*locale-neutral/i
          : /người học đã đăng nhập[\s\S]*lưu hoặc bỏ lưu[\s\S]*bài học hiện tại[\s\S]*trung lập theo locale/i,
      );
      for (const task of ['Candidate task A', 'Candidate task B', 'Candidate task C']) {
        expect(practice, `${locale} lesson 05 includes ${task}`).toContain(task);
      }
      expect(practice, `${locale} lesson 05 plants a real two-way dependency cycle`).toContain('A ↔ B');
      expect(practice, `${locale} lesson 05 shows candidate A and B overlapping the contract file`).toMatch(
        /Candidate task A[\s\S]*src\/modules\/bookmarks\/contracts\.ts[\s\S]*Candidate task B[\s\S]*src\/modules\/bookmarks\/contracts\.ts/,
      );
      expect(practice, `${locale} lesson 05 identifies the two opposing wait conditions`).toMatch(
        locale === 'en' ? /A waits for B[\s\S]*B waits for A/i : /A chờ B[\s\S]*B chờ A/i,
      );
      expect(practice, `${locale} lesson 05 contains the resolved ownership and dependency table`).toMatch(
        /\| `src\/modules\/bookmarks\/contracts\.ts` \| A \|/,
      );
      expect(practice, `${locale} lesson 05 assigns UI, tests, and integration ownership`).toMatch(
        /\| `src\/components\/bookmark-button\.tsx` \| B \|[\s\S]*\| `tests\/bookmarks-flow\.test\.ts` \| C \|[\s\S]*integrat(?:ion|or|ed)/i,
      );
      expect(practice, `${locale} lesson 05 states save and remove behavior`).toMatch(
        locale === 'en' ? /save[\s\S]*remove/i : /lưu[\s\S]*bỏ lưu/i,
      );
      expect(practice, `${locale} lesson 05 provides focused integration commands and evidence criteria`).toMatch(
        /pnpm exec vitest run tests\/bookmarks-flow\.test\.ts[\s\S]*pnpm typecheck[\s\S]*git diff/i,
      );
    }
  });

  it('does not ask learners to restore unrelated repository work without task-owner approval', () => {
    for (const locale of ['en', 'vi'] as const) {
      const lesson = readLesson(locale, '04-repository-instructions-and-least-privilege');
      const recovery = readSection(lesson, 'pitfalls-diagnosis');

      expect(recovery, `${locale} lesson 04 preserves unexpected changes`).toMatch(
        locale === 'en'
          ? /stop[\s\S]*preserve the current state[\s\S]*report the out-of-scope paths[\s\S]*ask the task owner[\s\S]*before restoring, reverting, or editing/i
          : /dừng[\s\S]*giữ nguyên trạng thái hiện tại[\s\S]*báo các đường dẫn ngoài phạm vi[\s\S]*hỏi chủ nhiệm vụ[\s\S]*trước khi khôi phục, hoàn tác hoặc sửa/i,
      );
      expect(recovery, `${locale} lesson 04 does not direct unilateral restoration`).not.toMatch(
        locale === 'en' ? /restore only the out-of-scope changes/i : /tự khôi phục phần ngoài phạm vi/i,
      );
    }
  });

  it('keeps lesson 05 a paper-only exercise with valid contracts and a complete scope review', () => {
    for (const locale of ['en', 'vi'] as const) {
      const lesson = readLesson(locale, '05-delegation-and-parallel-boundaries');
      const practice = readSection(lesson, 'guided-practice');

      expect(practice, `${locale} lesson 05 labels all checks as planned`).toMatch(
        locale === 'en'
          ? /paper exercise[\s\S]*no runnable repository[\s\S]*planned[^\n]*(?:not run|not executed)/i
          : /bài tập trên giấy[\s\S]*không có repository chạy được[\s\S]*dự kiến[\s\S]*(?:chưa chạy|chưa thực thi)/i,
      );
      expect(practice, `${locale} lesson 05 distinguishes plans from actual results`).toMatch(
        locale === 'en'
          ? /mark every command as planned and its result as [“"]not run[”"]/i
          : /ghi mỗi lệnh là dự kiến và kết quả là “chưa chạy”/i,
      );
      expect(practice, `${locale} lesson 05 inventories tracked and untracked changes`).toContain(
        '`git status --short --untracked-files=all`',
      );
      expect(practice, `${locale} lesson 05 inspects the unstaged complete diff`).toContain(
        '`git diff --no-ext-diff --`',
      );
      expect(practice, `${locale} lesson 05 inspects the staged complete diff`).toContain(
        '`git diff --cached --no-ext-diff --`',
      );
      expect(practice, `${locale} lesson 05 accounts for untracked file contents`).toMatch(
        locale === 'en' ? /read every listed untracked file/i : /nội dung của mọi file chưa theo dõi/i,
      );
      expect(practice, `${locale} lesson 05 does not use a filtered diff to prove full scope`).not.toContain(
        '`git diff -- src/modules/bookmarks/contracts.ts',
      );
      expect(practice, `${locale} lesson 05 uses a valid TypeScript function contract`).toContain(
        'export type SetBookmark = (command: BookmarkCommand) => Promise<BookmarkResult>;',
      );
      expect(practice, `${locale} lesson 05 removes the unimplemented function declaration`).not.toMatch(
        /export function setBookmark\(command: BookmarkCommand\): Promise<BookmarkResult>;/,
      );
      expect(practice, `${locale} lesson 05 has a reachable paper-exercise pass condition`).toMatch(
        locale === 'en'
          ? /plan marks all checks as planned with “not run” results/i
          : /kế hoạch đánh dấu mọi kiểm tra là dự kiến với kết quả “chưa chạy”/i,
      );
    }
  });

  it('describes prompt-injection sources without requiring malicious intent', () => {
    const lesson = readLesson('vi', '07-untrusted-input-prompt-injection-and-sensitive-data');
    const concepts = readSection(lesson, 'concepts-mental-model');

    expect(concepts).toMatch(/có thể[^.]*có chủ đích[^.]*vô tình/i);
    expect(concepts).not.toContain('đầu vào được tạo có chủ đích');
  });

  it('uses clear Vietnamese terms for malformed CSV and type consistency', () => {
    const lesson03 = readLesson('vi', '03-plans-and-acceptance-criteria');
    const lesson05 = readLesson('vi', '05-delegation-and-parallel-boundaries');

    expect(lesson03).toContain('Bản ghi CSV sai định dạng');
    expect(lesson03).not.toContain('Record lỗi định dạng');
    expect(lesson05).toContain('Kiểm tra tính nhất quán kiểu dữ liệu');
    expect(lesson05).not.toContain('Tích hợp kiểu');
  });
});
