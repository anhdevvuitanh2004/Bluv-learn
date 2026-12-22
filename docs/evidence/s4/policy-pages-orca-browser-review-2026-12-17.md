# S4 policy-page Orca Browser review

- **Date:** 2026-12-17
- **Browser:** Orca Browser, page `11793a4b-ee4a-42bd-9565-d6d9c87a94ef`
- **Local preview:** `http://127.0.0.1:3210` with the isolated S4 synthetic fixture runner
- **Scope:** EN/VI Privacy, Terms, and About pages; no production account or data.

**Evidence boundary:** this record captures local Orca Browser observations and a separately recorded Playwright result under [ADR 0009](../../decisions/0009-s3-s4-review-policy.md). It is not human editorial/security or legal review and does not establish WCAG conformance. The owner waived VoiceOver review on 2026-12-13; no VoiceOver pass is claimed. No human content or policy-copy reviewer is recorded here.

## Route and responsive matrix

Each route was opened in Orca Browser. After every navigation, the viewport was reapplied and the app `main`, policy `article`, global `footer`, document client width, and document scroll width were measured separately.

| Route         | 1440 × 900                                                  | 390 × 844                                                  | 320 × 844                                                  |
| ------------- | ----------------------------------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------------- |
| `/en/privacy` | main/footer 1344 px; article 826 px; no horizontal overflow | main/footer 390 px; article 358 px; no horizontal overflow | main/footer 320 px; article 288 px; no horizontal overflow |
| `/en/terms`   | main/footer 1344 px; article 826 px; no horizontal overflow | main/footer 390 px; article 358 px; no horizontal overflow | main/footer 320 px; article 288 px; no horizontal overflow |
| `/en/about`   | main/footer 1344 px; article 826 px; no horizontal overflow | main/footer 390 px; article 358 px; no horizontal overflow | main/footer 320 px; article 288 px; no horizontal overflow |
| `/vi/privacy` | main/footer 1344 px; article 826 px; no horizontal overflow | main/footer 390 px; article 358 px; no horizontal overflow | main/footer 320 px; article 288 px; no horizontal overflow |
| `/vi/terms`   | main/footer 1344 px; article 826 px; no horizontal overflow | main/footer 390 px; article 358 px; no horizontal overflow | main/footer 320 px; article 288 px; no horizontal overflow |
| `/vi/about`   | main/footer 1344 px; article 826 px; no horizontal overflow | main/footer 390 px; article 358 px; no horizontal overflow | main/footer 320 px; article 288 px; no horizontal overflow |

At the 1440 CSS-pixel viewport, the browser document client width was 1425 px because of the vertical scrollbar; document scroll width remained 1425 px. At 390 and 320 px, document client and scroll widths matched the viewport exactly. Long-page vertical scrolling is expected.

## Interaction and presentation

- In Orca Browser, the first Tab was observed on `/en/privacy` and focused the “Skip to main content” link targeting `#policy-content`.
- The EN and VI route snapshots exposed one page `h1`, ordered section `h2` headings, named section regions, a localized language switch to the matching policy page, and the shared “Site information” footer navigation.
- Separately, [`s4-policy-pages.spec.ts`](../../tests/e2e/s4-policy-pages.spec.ts) checks all six route cases at 1440 × 900, 390 × 844, and 320 × 844. At desktop it asserts the first Tab focuses the skip link, checks heading order and localized Privacy/Terms/About navigation links, and runs Axe. The recorded final combined S4 run passed these policy-page cases 6/6. This is automated test evidence; it does not extend the Orca Browser first-Tab observation to the other five routes.
- Visual inspection showed a centered reading column at desktop and a single-column layout at both mobile widths. The 82-character reading width is narrower than the earlier full-width desktop panel. The 320 px layout keeps navigation and policy text within the viewport.
- The policy-page Playwright cases passed 6/6 in the final combined S4 E2E run, including the route structure, keyboard check, Axe scan at desktop, and main/footer width checks at all three viewports. Both EN/VI certificate learner flows passed in the same final run, for 9/9 total.
- Orca's Next development preview emitted inline-style CSP-blocked messages from the development harness. This is recorded as a harness observation; the console is not claimed clean. VoiceOver work stopped under the owner's 2026-12-13 waiver. No VoiceOver pass or formal conformance review is claimed; browser observations and Axe results do not establish WCAG conformance.
- The first combined attempt was 8/9: the secondary learner in the EN revocation test used a second browser page for the complete interactive account flow and intermittently lost its sign-in status. The test now retains the full UI signup/verify/sign-in flow for the primary learner and creates the second authenticated identity through the same localized signup/verification/sign-in routes in its isolated context. A focused EN/VI rerun passed 2/2 and the subsequent full S4 run passed 9/9. This changes only the test setup for the second actor; both accounts still receive real sessions before the cross-user revoke assertion.
- During the final dev E2E run, Next emitted a React state-update-before-mount warning, aborted-request `ECONNRESET` messages, and one destination-stream error while pages were navigating. All nine tests passed; the dev console is not represented as clean, and these messages remain a development-harness follow-up.

## Teardown

The final fixture E2E runner exited 0, logged `server stopped`, and confirmed its temporary PostgreSQL cluster offline. The separate integration cluster at `/private/tmp/bluv-s4-cert-20261217-01/pgdata` was stopped after the final integration run; `pg_ctl status` reported no server and `pg_isready` returned no response. The 57435 TCP listener was absent.

## Orca Browser handoff refresh

The preview was restarted after the local checks at `http://127.0.0.1:3210` with readiness at `http://127.0.0.1:3215/ready`, using the disposable root `/private/tmp/bluv-s4-certificate-CpvdjK`. The runner started PostgreSQL 17.4 over a private Unix socket with TCP listening disabled. Readiness and `/en/privacy` and `/vi/privacy` returned HTTP 200.

In Orca Browser, page `7ac4c3b2-2b07-4979-b20b-705fdec7708e` is open at `/en/privacy`. After applying each viewport, the 390 × 844 measurement was viewport/client/scroll/body/main 390 px and article 358 px; at 320 × 844 those widths were 320 px and article 288 px. Both mobile widths had no horizontal overflow. At 1440 × 900, the document client/scroll widths were 1425 px due to the vertical scrollbar, main was 1344 px, and article was 826.4 px, with no horizontal overflow. The first capture caught the entrance animation; a later capture showed the page after it settled; no contrast measurement was made. The development preview still reports the previously recorded inline-style CSP messages, so its console is not claimed clean. A second Orca Browser tab, page `b8544767-543a-4a5f-8d51-0f82ddf411eb`, is open at `/en/account/sign-in` and rendered the localized sign-in form. The privacy tab remains at desktop width for owner inspection. Chrome was not used. The preview remains live; stop its runner and temporary database before any later test run that reuses ports 3210–3215.
