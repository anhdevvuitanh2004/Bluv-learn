# Independent AI review index — S3 books and S4 policy copy

**Recorded:** 2026-12-20. **Purpose:** Durable index of the independent AI review reports found under `/tmp` and the current repository evidence that addresses their findings.

These are AI reviews, not human editorial approval, security sign-off, legal advice, or publication approval. The review policy keeps human editorial/security review and publication as separate owner-gated steps ([ADR 0009, §2–5](../decisions/0009-s3-s4-review-policy.md#L12)). Review and correction reports are preserved in repository evidence. Task and dispatch identifiers are included where the worker records retained them; missing historical provenance is stated explicitly.

## S3 launch books

### Working with AI Agents — English

- **Review type:** Independent AI editorial review; not human approval.
- **Reviewer worker:** `structworker_59780f3f-86c5-4e52-a7d5-0f46c80edb64`.
- **Task ID:** `task_c45058d8447f` (from the matching review dispatch record).
- **Dispatch ID:** `ctx_b1b4ec5f3156`.
- **Date:** 2026-12-19.
- **Scope:** Repository instructions, curriculum, manifest, all eight English lessons and quizzes, final test, and local technical examples. External references were not fetched; no tests, builds, servers, or edits were run during review.
- **Source report:** [durable review copy](s3/ai-agents-english-editorial-review-2026-12-19.md).

**Findings:** Two major lab-completeness issues and one minor metadata issue: lesson 03 lacked the complete import-planning task packet; lesson 05 lacked the feature/file fixture containing the intended shared-file overlap and dependency cycle; lesson 01 used `prerequisites: []` instead of the curriculum's explicit `none` sentinel.

**Correction evidence:** The correction record says all three issues were addressed in English and Vietnamese, including complete task cards and the `none` sentinel, with a focused red/green regression, content validation, and scoped formatting. Current English lesson evidence includes the task card and acceptance criteria ([lesson 03](../../content/books/working-with-ai-agents/en/lessons/03-plans-and-acceptance-criteria.mdx#L34), [lesson 05](../../content/books/working-with-ai-agents/en/lessons/05-delegation-and-parallel-boundaries.mdx#L34), [lesson 01](../../content/books/working-with-ai-agents/en/lessons/01-capabilities-and-limits.mdx#L6)); the bilingual regression checks the sentinel and task cards ([sentinel](../../tests/unit/content/working-with-ai-agents-quality.test.ts#L114), [lesson 03 task card](../../tests/unit/content/working-with-ai-agents-quality.test.ts#L127), [lesson 05 dependency graph](../../tests/unit/content/working-with-ai-agents-quality.test.ts#L180)). See the [durable correction evidence](s3/ai-agents-english-corrections-2026-12-19.md).

### Working with AI Agents — Vietnamese

- **Review type:** Independent AI Vietnamese editorial/technical review followed by a separate clean-context correction rereview; neither is human approval.
- **Reviewer/task ID:** The historical worker task/dispatch IDs were not retained. A new clean-context readiness pass is recorded at [Vietnamese final-readiness review](s3/vietnamese-final-readiness-review-2026-12-20.md), reviewer `/root/s3_vietnamese_final_review`.
- **Date:** 2026-12-20.
- **Scope:** All eight EN/VI lesson pairs, roadmaps, metadata, resources, quizzes, final tests, hashes, and the S3b rubric; external source claims were reviewed by the initial reviewer. The correction rereview checked all six addressed findings, hash parity, and draft status. Neither review changed files or ran runtime checks.
- **Original report:** [Vietnamese editorial review](s3/ai-agents-vietnamese-editorial-review-2026-12-20.md).

**Findings and disposition:** The initial review reported three Major instructional/safety gaps and three Minor technical/translation issues. The VI correction record documents a red-first regression with four failures and nine passing tests after edits, plus content validation and formatting. A separate clean-context rereview found no remaining finding; all eight VI source hashes matched their EN sources and the book remained draft. The new final-readiness pass found two minor Database terminology issues, recorded in [Vietnamese final-readiness review](s3/vietnamese-final-readiness-review-2026-12-20.md). Its red-first correction run recorded two failures/seven passes, then the focused suite passed 9/9. Subsequent clean-context reviews found omitted quiz 08 progress terms and a final-test enrollment glossary mismatch; both were corrected with targeted red/green regressions. The focused suite passed 10/10 after the final wording change. Content validation passed with zero stale sourceHash warnings and scoped formatting passed. The [final enrollment rereview](s3/vietnamese-final-enrollment-rereview-2026-12-20.md) found no remaining enrollment-term mismatch. This closes these AI-review findings only; human review remains required.

### Database — English

- **Review type:** Independent AI editorial review; not human approval.
- **Reviewer worker:** `structworker_55031b87-d728-4545-a213-39be3b830d23`.
- **Task ID:** `task_fc09f68915ff` (from the matching review dispatch record).
- **Dispatch ID:** `ctx_a321ef855f0e`.
- **Date:** Not stated in the report; its file timestamp is 2026-12-19.
- **Scope:** All ten English Database lessons and quizzes, the final test, curriculum, and local PostgreSQL 18.7 evidence for applicable lessons. External links were not reopened; no tests, builds, servers, or edits were run during review.
- **Source report:** [durable review copy](s3/database-english-editorial-review-2026-12-19.md).

**Findings:** None. The reviewer reported no actionable editorial or instructional issue. No correction was required for this review. The English materials and technical evidence are in [`content/books/database/en`](../../content/books/database/en/roadmap.mdx).

### Database — Vietnamese

- **Review type:** Independent AI Vietnamese editorial review followed by separate read-only correction rereview; not human approval.
- **Reviewer/task ID:** The review dispatch did not retain a task ID in the repository report.
- **Date:** 2026-12-20.
- **Scope:** All ten EN/VI lesson pairs, quizzes, final tests, roadmaps, terminology, technical claims, hashes, local PostgreSQL evidence, and draft status. The correction rereview checked the four original findings, hash parity, and draft state; it ran no tests or services.
- **Original report:** [Vietnamese editorial review](s3/database-vietnamese-editorial-review-2026-12-20.md).

**Findings and disposition:** The initial review reported three Minor issues: explicit prerequisites, an enforceable enrollment-pair uniqueness contract, and a checkable PostgreSQL operation. The red-first correction run recorded three failures before changes and six passing focused checks afterward, with content/hash and formatting checks green. The separate rereview found all four cited issues resolved and confirmed draft status and EN/VI source-hash parity. Its optional wording suggestion (`course` → `khóa học`) was also corrected in `db-final-q04-b`; the added regression failed before the copy change, then the focused database editorial suite passed 7/7 with content validation and formatting green. See [correction evidence](s3/database-vietnamese-minor-corrections-2026-12-20.md) and [correction rereview](s3/database-vietnamese-correction-rereview-2026-12-20.md). Human Vietnamese editorial/security review and publication approval remain open.

### Testing — English

- **Review type:** Independent AI editorial review; not human approval.
- **Reviewer worker:** `structworker_ba243f2b-8417-451c-af2f-5f7ac52ad411`.
- **Task ID:** `task_80d5f14dc578` (from the matching review dispatch record).
- **Dispatch ID:** `ctx_f31cf8d4421d`.
- **Date:** 2026-12-19.
- **Scope:** All seven English lessons and quizzes, final test, curriculum and S3a requirements, with repository-local technical checks. External references were not checked live; no tests, builds, servers, or edits were run during review.
- **Source report:** [durable review copy](s3/testing-english-editorial-review-2026-12-19.md).

**Findings:** Two major and two minor issues: the attempt-limit example omitted assessment/version scope and the rolling 24-hour window; six labs depended on absent scaffolds or fixtures; lesson 01 omitted the `none` prerequisite sentinel; several distractors shared generic explanations.

**Correction evidence:** The correction record says the policy and labs were rewritten as complete bilingual paper exercises, prerequisite metadata was corrected in both locales, and distractor feedback was made option-specific. It records focused regression results and content/format checks; see the [durable correction evidence](s3/testing-english-corrections-2026-12-19.md). Current assertions cover both locales' lab inputs/results, the attempt rule and expiry boundary, prerequisites, and distinct feedback ([paper labs](../../tests/unit/content/testing-editorial-quality.test.ts#L90), [attempt rule](../../tests/unit/content/testing-editorial-quality.test.ts#L117), [prerequisite and distractor checks](../../tests/unit/content/testing-editorial-quality.test.ts#L145)). Representative corrected source is [lesson 02 EN](../../content/books/testing/en/lessons/02-requirements-to-cases-and-boundaries.mdx#L32) and [lesson 02 VI](../../content/books/testing/vi/lessons/02-requirements-to-cases-and-boundaries.mdx#L32); the test covers all six affected labs in EN and VI.

### Testing — Vietnamese

- **Review type:** Independent AI Vietnamese editorial review followed by a focused correction rereview; neither is human approval.
- **Reviewer/task ID:** The review dispatch did not retain a task ID in the repository report.
- **Date:** 2026-12-20.
- **Original report:** [Vietnamese editorial review](s3/testing-vietnamese-editorial-review-2026-12-20.md).

**Findings and disposition:** The review found two Minor terminology/accuracy issues: inconsistent completion wording and an unqualified summary of WCAG keyboard criterion 2.1.1. The correction record documents three red regression assertions, seven passing focused cases, zero stale source hashes, and formatting checks. See [correction evidence](s3/testing-vietnamese-minor-corrections-2026-12-20.md) and current bilingual checks in the [Testing quality test](../../tests/unit/content/testing-editorial-quality.test.ts#L90), [Vietnamese lesson 01](../../content/books/testing/vi/lessons/01-the-value-of-feedback.mdx#L6), and [Vietnamese lesson 07](../../content/books/testing/vi/lessons/07-weak-or-flaky-tests-and-ci-diagnosis.mdx#L32). Human Vietnamese editorial review and publication approval remain open.

### Post-correction distractor feedback — targeted bilingual rereview

- **Review type:** Clean-context AI rereview of distractor feedback after the exhaustive S3a correction; not a full Vietnamese editorial review or human approval.
- **Scope:** Current English and Vietnamese lesson quizzes and final tests, source-hash parity, draft status, and the exhaustive regression test. The reviewer ran no tests or runtime commands and changed no files.
- **Outcome:** No material content, answer-key, or translation mismatch. One Minor coverage gap was identified because the exhaustive test allowed three distinct but insubstantial explanations. The test now enforces the existing minimum substantive-length rule for every question, and the reviewer confirmed that this closes the finding.
- **Evidence:** [Rereview record](testing-distractor-feedback-rereview-2026-12-20.md), [exhaustive regression](../../tests/unit/content/testing-editorial-quality.test.ts#L69), and the focused 8/8 rerun with zero stale source hashes recorded there. The content remains draft; semantic relevance still requires editorial judgment.

## S4 Privacy, Terms, and About policy copy

### English

- **Review type:** Independent AI product-fact/editorial review; not human editorial, security, or qualified legal sign-off.
- **Reviewer worker:** `structworker_715885d8-5182-4cfb-b345-3a88072cf353`.
- **Task ID:** `task_eaa1cc88913a` (from the matching review dispatch record).
- **Dispatch ID:** `ctx_df57e98d441c`.
- **Date:** 2026-12-19.
- **Scope:** English policy strings, routes/renderer, current evidence record, and local product facts. No tests, builds, servers, browsing, or repository edits were performed during review.
- **Source report:** [durable initial review](s4/policy-copy-english-initial-review-2026-12-19.md); the three residual copy findings from the post-correction review are in [English final rereview](s4/policy-copy-english-final-rereview-2026-12-20.md).

**Findings:** One major issue and four minor issues: deletion copy described a flow that fails with the unconfigured email sender; guest-progress wording implied import ended browser storage; certificate-name storage and active consent were not clearly separated; withdrawal copy omitted platform share links/previews; and “keep routes unpublished” implied a gate that route code does not implement.

**Correction evidence:** Current English and Vietnamese copy now states that an otherwise-valid deletion request is unavailable while the local sender is unconfigured, clarifies that only guest progress still in browser storage is excluded from account export, and describes certificate verification pages as opened from share links while preserving the third-party cached-copy caveat. The bilingual assertions are in the [policy-copy test](../../tests/unit/policies/policy-copy.test.ts#L11); current string evidence is in [messages/en.json](../../messages/en.json#L39) and the product-fact/release record ([facts](policy-copy-review.md#L11), [route and release gate](policy-copy-review.md#L30)). Publication remains gated on owner-provided details and required human review.

### Vietnamese

- **Review type:** Separate independent AI Vietnamese-language and product-fact review; not human editorial, security, or qualified legal sign-off.
- **Reviewer worker:** `structworker_aae4b064-a12d-4299-8d3b-6b05abf1f249`.
- **Task ID:** `task_c1f1c7d4ce43` (from the matching review dispatch record).
- **Dispatch ID:** `ctx_bcba9cc33dfd`.
- **Date:** Not stated in the report; its file timestamp is 2026-12-19.
- **Scope:** Vietnamese Privacy, Terms, and About copy compared with English and checked against local product behavior and the S4 plan. No tests, builds, servers, browsing, or edits were performed during review.
- **Source report:** [durable initial review](s4/policy-copy-vietnamese-initial-review-2026-12-19.md) and [Vietnamese final rereview](s4/policy-copy-vietnamese-final-rereview-2026-12-20.md), reviewer `/root/s4_policy_vi_rereview`.

**Findings:** Four minor issues: About overstated guest-progress availability; Terms did not tie assessment results clearly to the version used for that attempt; consent language did not consistently describe the active state and withdrawal effect; Privacy omitted the account-export feature and its limits.

**Correction evidence:** The current Vietnamese strings address those points and remain paired with English: [account export](../../messages/vi.json#L39), [guest progress](../../messages/vi.json#L43), [certificate consent and withdrawal](../../messages/vi.json#L47), [version used in the attempt](../../messages/vi.json#L67), and [About storage limits](../../messages/vi.json#L98). The shared [policy-copy test](../../tests/unit/policies/policy-copy.test.ts#L38) checks these claims and EN/VI catalog parity. The policy record still says no human Vietnamese editor or qualified legal reviewer has signed off ([review gate](policy-copy-review.md#L28)); S4 acceptance and release remain open.

**Post-correction disposition:** The clean-context Vietnamese final rereview found no remaining copy mismatch across EN/VI Privacy, Terms, and About or the checked local route/product facts. It specifically rechecked verification links versus previews, export scope for imported completions and browser-held guest progress, local deletion sender behavior, assessment-version wording, active consent, and owner-gated policy gaps. This closes the reviewed AI copy findings only; it is not human editorial, security, qualified legal, or publication approval.

## Review coverage gaps and release gates

- Independent AI Vietnamese editorial reviews now exist for Working with AI Agents, Database, and Testing, with correction records and clean-context rereviews where listed above. The current S3 Vietnamese final-readiness review's two Minor Database terminology issues and two clean-context follow-up issues were corrected with red-first regression evidence. The final enrollment rereview found no remaining mismatch; the quiz 08 and final-test wording now use the reviewed terms consistently. These reviews do not satisfy the required human Vietnamese editorial review; all three books remain drafts.
- The English book reviews and S4 policy reviews are AI evidence only. They do not constitute human editorial, security, or legal approval. Keep the books draft and do not publish policy copy until the owner-gated information and reviews are recorded, as required by [ADR 0009](../decisions/0009-s3-s4-review-policy.md#L12) and the [S4 policy review record](policy-copy-review.md#L30).
- The S4 copy corrections do not resolve jurisdiction/controller details, legal review, or production readiness. The policy record lists these outstanding checks and states that the routes are available in a running app without a publication gate ([required verification](policy-copy-review.md#L18), [release gate](policy-copy-review.md#L30)). The final Vietnamese rereview found no copy findings but did not assess legal sufficiency or approve release.

## Exact source reports and correction records read

Review reports:

- [AI Agents EN review](s3/ai-agents-english-editorial-review-2026-12-19.md), [Database EN review](s3/database-english-editorial-review-2026-12-19.md), and [Testing EN review](s3/testing-english-editorial-review-2026-12-19.md)
- [AI Agents VI review](s3/ai-agents-vietnamese-editorial-review-2026-12-20.md), [Database VI review](s3/database-vietnamese-editorial-review-2026-12-20.md), [Testing VI review](s3/testing-vietnamese-editorial-review-2026-12-20.md), [S3 final-readiness VI review](s3/vietnamese-final-readiness-review-2026-12-20.md), [final terminology rereview](s3/vietnamese-final-terminology-rereview-2026-12-20.md), [final clean-context rereview](s3/vietnamese-final-clean-rereview-2026-12-20.md), and [final enrollment rereview](s3/vietnamese-final-enrollment-rereview-2026-12-20.md)
- [S4 initial English review](s4/policy-copy-english-initial-review-2026-12-19.md), [initial Vietnamese review](s4/policy-copy-vietnamese-initial-review-2026-12-19.md), [English final rereview](s4/policy-copy-english-final-rereview-2026-12-20.md), and [Vietnamese final rereview](s4/policy-copy-vietnamese-final-rereview-2026-12-20.md)

Correction evidence reports:

- [AI Agents EN corrections](s3/ai-agents-english-corrections-2026-12-19.md), [Testing EN corrections](s3/testing-english-corrections-2026-12-19.md), and [S4 policy-copy corrections](s4/policy-copy-review.md)
- [AI Agents VI corrections](s3/ai-agents-vietnamese-corrections-2026-12-20.md), [AI Agents VI rereview](s3/ai-agents-vietnamese-correction-rereview-2026-12-20.md), [Database VI corrections](s3/database-vietnamese-minor-corrections-2026-12-20.md), [Database VI rereview](s3/database-vietnamese-correction-rereview-2026-12-20.md), and [Testing VI corrections](s3/testing-vietnamese-minor-corrections-2026-12-20.md)

Task, dispatch, and terminal worker IDs above were read from their matching dispatch records. Some earlier VI review/correction tasks did not retain identifiers in the repository. Current S3 VI final-readiness and rereview reports and the S4 VI final rereview identify their clean-context reviewers directly.
