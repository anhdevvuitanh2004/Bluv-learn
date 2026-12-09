# Environment Check (G0.0)

- Check date: 2026-12-09
- Repository: local Bluv-learn checkout (personal home-directory path redacted in this public report)
- Scope: read-only environment checks. No dependencies were installed; no application tests were run.
- Output redaction: absolute paths containing a personal home directory or local checkout path are shown as `$HOME` or `[REDACTED_LOCAL_PATH]`; commands and capability results are otherwise unchanged.

## Instruction files and automatic loading

The repository contains `AGENTS.md` and `PROMPT.md`. `PROMPT.md` instructs the agent to read `AGENTS.md`. In the initial check, the repository's `AGENTS.md` was read manually with `cat AGENTS.md`; that run did not prove automatic loading.

### Clean-runtime observation

A fresh GPT-6-Luna Max agent was launched in the project path. Before opening or searching files or running repository commands, it reported that `AGENTS.md` was automatically present in its project-specific instructions. The agent reported that it did not know whether `PROMPT.md` was present. This records the observed result for that clean runtime; it does not establish automatic loading of `PROMPT.md` or behavior in every runtime configuration.

Commands and outputs:

```text
$ pwd
[REDACTED_LOCAL_PATH]

$ rg --files -g 'AGENTS.md' -g 'CLAUDE.md' -g 'GEMINI.md' -g 'README*' -g 'package.json' -g 'package-lock.json' -g 'pnpm-lock.yaml' -g 'yarn.lock' -g 'docs/environment.md' -g '.git' -g 'mise.toml' -g '.nvmrc' -g '.node-version' -g 'Dockerfile' -g 'docker-compose.yml' -g 'compose.yaml'
AGENTS.md

$ find . -maxdepth 4 \( -name AGENTS.md -o -name PROMPT.md -o -name SKILL.md -o -name skills \) -print
./PROMPT.md
./AGENTS.md
```

The first file search did not include hidden files. `ls -la` showed `.git`, `AGENTS.md`, and `PROMPT.md` at the repository root; no `docs/` directory existed at check time.

```text
$ ls -la
total 48
drwxr-xr-x@  5 tb  staff    160 Dec  9 20:27 .
drwx------@ 33 tb  staff   1056 Dec  9 20:27 ..
drwxr-xr-x@ 12 tb  staff    384 Dec  9 20:27 .git
-rw-r--r--@  1 tb  staff  10927 Dec  9 20:27 AGENTS.md
-rw-r--r--@  1 tb  staff  12166 Dec  9 20:27 PROMPT.md
```

## Shell and toolchain

```text
$ printf 'SHELL=%s\n' "$SHELL"; zsh --version
SHELL=/bin/zsh
zsh 5.9 (arm-apple-darwin24.2.0)

$ command -v node
/opt/homebrew/bin/node
$ node --version
v25.4.0

$ command -v git
/opt/homebrew/bin/git
$ git --version
git version 2.49.0

$ command -v docker
/usr/local/bin/docker
$ docker --version
Docker version 29.0.1, build eedd969
```

## Internet and Docker daemon

```text
$ curl -I --max-time 10 https://example.com
HTTP/2 200
date: Wed, 09 Dec 2026 13:27:57 GMT
content-type: text/html; charset=utf-8
server: cloudflare
last-modified: Tue, 08 Dec 2026 17:46:19 GMT
allow: GET, HEAD
accept-ranges: bytes
age: 1
cf-cache-status: HIT
cf-ray: a67459a62eac09fc-HKG
alt-svc: h3; ma=86400

$ docker info --format '{{.ServerVersion}}'
exit 1
failed to connect to the docker API at unix://$HOME/.docker/run/docker.sock; check if the path is correct and if the daemon is running: dial unix $HOME/.docker/run/docker.sock: connect: no such file or directory
```

At the initial check, the Docker CLI was installed but the daemon/socket was unavailable. The failure below was resolved by the follow-up check:

```text
$ docker desktop start
✓ Starting Docker Desktop

$ docker desktop status
Status running

$ docker info --format "{{.ServerVersion}}"
29.0.1
```

The Docker server is now reachable and reports version `29.0.1`. The internet check confirms an HTTPS HEAD response from `example.com`; it does not validate access to other hosts.

## Git baseline and worktrees

```text
$ git status --short --branch
## main...origin/main

$ git rev-parse --show-toplevel
[REDACTED_LOCAL_PATH]

$ git rev-parse HEAD
4f5fd8980e762a239c6a697175280f0e6d58aaa4

$ git worktree list --porcelain
worktree [REDACTED_LOCAL_PATH]
HEAD 4f5fd8980e762a239c6a697175280f0e6d58aaa4
branch refs/heads/main
```

Git worktree support is available, with one worktree listed at the time of the check. No parallel worktree was created.

## Orca agents, skills, and MCP tools

`ORCA_CLI_COMMAND` was unset. `command -v orca` resolved to `/Applications/Orca.app/Contents/Resources/bin/orca`.

```text
$ "${ORCA_CLI_COMMAND:-orca}" agent installed --json
exit 0; JSON result included agent id `codex`, name `Codex`, default `true`.

$ "${ORCA_CLI_COMMAND:-orca}" agent list --json
exit 0; 8 local sessions listed. The JSON entries with `state: working` included Tech Lead, QA Engineer, Quản lý.

$ "${ORCA_CLI_COMMAND:-orca}" skills get orca-cli
exit status: 0; version-matched Orca CLI guide printed.

$ "${ORCA_CLI_COMMAND:-orca}" skills get orchestration
exit status: 0; version-matched orchestration guide printed.

$ "${ORCA_CLI_COMMAND:-orca}" bot tools
No tools of its own yet. 0 more from your Codex
```

Orca's orchestration guide describes starting about four workers at once. Only the `codex` agent CLI was reported as installed. The agent list is a snapshot of sessions, not a count of installed agent CLIs.

The relevant skill files used for this check are outside the repository (home-relative paths are shown to avoid publishing the local account name):

- `~/.agents/skills/orca-cli/SKILL.md`
- `~/.agents/skills/orchestration/SKILL.md`

The session also exposed system skills under `~/.codex/skills/.system` and plugin skills under `~/.codex/plugins/cache/openai-curated-remote`. The repository has no local `SKILL.md` or skills directory in the searched depth. Orca reported no additional MCP tools attached to this bot.

## Remaining verification

- Determine whether `PROMPT.md` is automatically loaded; its presence in the clean runtime was unknown.
- Recheck available parallel agent/worktree capacity if a task requires concurrent workers; this check created none.
- No application dependencies, scripts, or tests were checked because the repository had no package manifest in the listed file search and this G0.0 check did not run application tests.
