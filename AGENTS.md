# Development rules

Rules for anyone changing this repository: coding agents and people.

## Boundary

- The agent lives in `pure-agent`. This repository only shows it and controls it, through `pure --rpc`.
- If the interface needs something the protocol lacks, add it to `pure --rpc` first. Do not work around it here:
  no reading of the agent's session files, no copy of its logic, no import of its packages.
- One `pure --rpc` process per open session. A crash in one session must not touch another.
- Agents of other makers run as their own, unmodified programs that the user installed, over the protocol
  these speak (`src/main/acp`, `src/main/codex`; one record per maker in `src/main/makers`). Nothing of them is bundled.
  The window does not know which one it is, only what it can do; pure stays the default.
- They sign in themselves. Never ask for, read, store, log or pass on their tokens, keys or credential files. Their
  status comes from their own command or protocol answer, and of that only the version and a yes or no is kept.

## Interface

- Extremely minimal. Every element has to justify itself; when in doubt, leave it out.
- The user can always see what is running and stop it.
- Nothing that widens what the agent may do happens with a single click.
- State shown on screen is true: a test result expires when the code changes after it.

## Performance

These are targets, not measurements. Test them in CI once there is an app.

- Ready for typing within 1 second of launch.
- No dropped frames while a reply streams in.
- Only visible messages are rendered, and only open sessions hold a process.

## Security

- The window has no Node access: context isolation and sandbox on, node integration off, a narrow preload bridge.
- Model output, file contents and tool output are untrusted. Never render them as HTML without escaping.
- Keys are never logged, shown in full, or passed to the window after they are saved.

## Code and Git

- Strict TypeScript, ESM. No `any` without a comment that says why. Validate at the process boundary, trust types inside.
- Windows is a first-class platform.
- Tests need no network, no real model and no API keys. No sleeps and no retries.
- Conventional Commits, at most 72 characters in the title. Small pull requests, one change each, squash merged.
- Commit messages end with how the change was verified.
- Never commit secrets or personal data. Add a dependency only with a reason in the pull request, and pin it.
- Plain, direct technical English in documentation. No marketing language, no emoji.
