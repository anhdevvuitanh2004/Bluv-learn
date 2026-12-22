# S1 Docker content isolation — current-source build

## Build record

- Runtime: Node.js `24.24.0`, pnpm `12.28.0`, Docker Engine `29.0.1`, local `linux/arm64` builder.
- Command: `pnpm docker:build --tag bluv-learn:s1-final-source-20261213`.
- Exit status: `0`. Docker's frozen install downloaded 472 packages; the production `pnpm build` completed on Next.js `16.5.1` and emitted the dynamic route table.
- Content preparation reported: `Docker content prepared: 0 published book(s), 0 stale sourceHash warning(s).`
- Local image ID and repo/index digest: `sha256:bd9d92c2309975d7bda9bf8b27e4439f437589bc7b03f1330d1b542e44f397f3`.
- BuildKit `linux/arm64` image manifest digest: `sha256:f936372807ebd2b54a2b84c1d479efba7020b15223f4304b6ab90c03a9846911`.
- BuildKit index/manifest-list digest: `sha256:bd9d92c2309975d7bda9bf8b27e4439f437589bc7b03f1330d1b542e44f397f3`.
- Pinned Node base: `node:24.24.0-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8`.

## Runtime inspection

Ran the image's Node executable as its configured default user with a read-only inspection command; the container reported UID `1000` and user `node`. `/app/content/books` contained zero entries, `/app/content/books/database/book.json` was absent, and the Database draft lesson path was absent. The inspection container used `--rm` and was removed when the command exited. The build wrapper removed its generated `docker-content` tree in `finally`; no app server or port was started.

The repository currently has zero published books. This run verifies that the Database draft is absent from the current-source image, but cannot demonstrate a positive published-book inclusion. Synthetic preparation tests exercise that selection path. The image remains local only: it was not pushed, deployed, or used with production access or data.
