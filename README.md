# pure desktop

The desktop app for [pure-agent](https://github.com/pixelieee/pure-agent), a coding agent powered purely by the model.

**Status: just started.** There is no app to run yet.

## How it fits together

| Part | Lives in | Job |
|---|---|---|
| Agent, tools, sessions, models | `pure-agent` | Does the work |
| Windows, conversation, review, settings | this repository | Shows the work and asks the user |

The app is Electron with a React interface. It starts one `pure --rpc` process per open session and talks to it
in JSON lines over standard input and output. It does not import the agent's code.

You bring your own API key. There is no account and no sign-in.

## Order of work

1. In `pure-agent`: extend `pure --rpc` to list and restore sessions, switch models and permission modes, and set up keys.
2. Usable every day: open a project, run a task, approve commands, review changes, restore sessions.
3. Notes on lines of a change, several workers at once, a worktree per task.
4. Installers, signing and updates.

## License

[MIT](LICENSE)
