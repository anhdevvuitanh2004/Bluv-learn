# S1 Docker content isolation — local build record

This is a historical local build record, not final-source acceptance evidence. The exact source fingerprint and wall-clock build timestamp were not retained; later S1 source changes require a fresh build and inspection.

## Build

- Runtime: Node.js `24.24.0`, pnpm `12.28.0`, Docker local image builder.
- Command: `npx --yes --package=node@24.24.0 --package=pnpm@12.28.0 -c 'pnpm docker:build --tag bluv-learn:s1-content-isolation-task-178f8f73e871'`.
- Exit status: `0`. The frozen install fetched packages from the public npm registry; no image push or deployment occurred.
- Content preparation reported: `Docker content prepared: 0 published book(s), 0 stale sourceHash warning(s).`
- Local image ID/repo digest: `sha256:3e06513175cc9b76f773ef63adf9cdd4027884003f22aef1badd52b4b805881a`.
- BuildKit image manifest digest: `sha256:b64539d1b256a05995bd81e1973f9e32e1475dc288c4d5c2814883310485ad19`.
- Pinned Node base digest: `sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8`.
- Exported platform/user: `linux/arm64`, `node`.

## Inspection and limits

- The exported image scan found the empty `app/content/books` directory, no files beneath it, and zero Database draft-marker matches across 9,639 filesystem entries.
- The repository had no published books during this run. Draft exclusion was observed; positive inclusion of a published lesson was not demonstrated.
- The temporary inspection container was removed, `docker-content` was absent afterward, and no tracked files were changed by the build task.
- Because the source fingerprint was not retained and the app changed afterward, this record does not close the final-source Docker build/runtime gate. Rebuild and inspect after S1 source changes settle.
