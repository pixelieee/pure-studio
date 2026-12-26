# Roadmap

What Pure Studio becomes, in the order it is built. A step starts when the one before it works for real, with a
real model, on Windows. Nothing here is a promise of a date.

## Rules for every feature

- It earns its place. If a task can be done well without it, it is left out.
- Look at how others do it first, by using them. Then choose. Neither a pile of everyone's features nor something odd.
- It can be reached by a click or by saying so. Commands with `/` are shortcuts, never the only way.
- Panels stay closed until they are needed. Empty sections are not shown.
- No text that explains the obvious: no hints in the message box, no captions under clear names.
- It is measured: launch, idle CPU, memory, frames while streaming.

## 1. Everyday work

| Feature | State |
|---|---|
| Projects and tasks, conversation, approval and question cards, changes, sessions, look and language | Built |
| Model and effort, permission mode, from the message box | Waits for `pure --rpc` |
| First-run set-up with your own API key | Waits for `pure --rpc` |
| The pages as designed: new task, settings with their own sidebar, changes at the end of a task | Next |
| Search, archive, rename | Next |
| Plan checklist, fixed below the conversation (see below) | Next |

## 2. More than one thing at a time

- **Tasks below a task.** What a task hands out is indented under it in the sidebar. Two levels, no more; deeper work is
  seen in the swarm graph. A parent folds, and shows when something below it waits for you.
- **Swarm graph.** Who works on what, who waits for whom, live, with a replay of how it went. It has to stay readable with
  30 workers.
- **A worktree per task**, so tasks that run side by side do not edit the same files.
- **Talking to a task that runs.** What you say gets an answer at once, and the work does not stop. The same words reach the
  work at its next step, so it can change course. The answer uses what `/btw` has in `pure` (no tools, not saved); `pure --rpc`
  needs one request for it.

## 3. Seeing the work

- **Task overview**, one panel for everything a task touches: where it runs, what it made, its changes and pull requests,
  what runs in the background, with a stop button on each.
- **Right side.** Changes today. Browser, terminal and files are candidates; which ones stay is decided after trying
  other apps, by what gets used.
- **Whiteboard** beside the conversation. Each board is a live page, not a picture. Select a part and ask about it.
- **Pull requests:** state, failed checks and review comments, with an offer to fix them. Through `gh`, which is already
  signed in; a GitHub connector is for those who want one.

## 4. Yours

- **Connectors** (MCP servers). The app ships none. One small form: name, command, arguments, environment, or paste the JSON.
  Before the first start it shows the exact command and says that it runs with your rights. browser-use and Cua are the
  two test cases. Control of the whole computer is off by default, is allowed for one session at a time, is always visible
  and can be stopped at once.
- **What the agent may do to the app**, in levels: look, change the view, change settings. You set the level.
- **Voice input.** A microphone beside the message box turns speech into text there; you read it before you send it. The app
  ships no model. One setting: an address, a model and, if needed, a key, for any service with the OpenAI transcription API,
  on the internet or on this computer. No list of models to download. Without it there is no microphone.
- **Your own interface**: layout, colours and visible parts by configuration, checked when loaded, one click back to the
  standard one. No code from others inside the window.

## 5. Elsewhere

- **An agent on another machine**, with the window here: `pure --rpc` needs only standard input and output, so SSH should be
  enough. Not tried yet.
- If the terminal earns its place on the right side, it is your own shell, `ssh` included.

## 6. Shipping

Installers, signing, updates. Releases are decided by the owner.

## Plan checklist

- The agent keeps the plan; the app shows it and never guesses.
- Several steps may be in progress at once, and all of them are lit. Each says who does it.
- When a task ends, a step that is still open is shown as not done. It is never ticked for looks.
- A step can wait for another one, and says so.

## Suggestions

The app may suggest a new task when the subject changes, and archiving when the work is merged. One small line that covers
nothing, with a button that says what it does. A suggestion that was ignored is not made again.
