# Pure Studio

The desktop app for [pure-agent](https://github.com/pixelieee/pure-agent), a coding agent powered purely by the model.

**Status: early.** It runs tasks and swarms in several projects at once, asks before commands and edits, shows, comments,
undoes and commits the changes, and manages models, agents and extensions. A task can also be given to opencode,
Antigravity or Codex, where they are installed. There is no release yet: the installer is built from this repository
(below).

## Run it

Node 22.18 or later, and a built checkout of `pure-agent` that is set up with a key (`pure` asks for one).

```
npm run setup
npm start
```

| Variable | Names |
|---|---|
| `PURE_STUDIO_AGENT` | The agent to run: the path of `packages/code/dist/main.js` in that checkout |
| `PURE_STUDIO_DATA` | The folder for settings and sign-ins, in place of `Pure Studio Dev` in the system's folder for app data |
| `PURE_STUDIO_COMPUTER` | The folder of a library with which agents use desktop programs; the calls it needs are in `src/main/computer/library.ts`. None comes with the app, and without one agents have no such tools |

| Command | Does |
|---|---|
| `npm run check` | Lint, format and types |
| `npm test` | Builds, then every test, with a stand-in for the agent |
| `npm run package` | Builds the installer for this system into `out/packages` |

## The installer

`npm run package` needs git and the network: it installs its tools (`packaging/`, with a lock file of their own) and builds
the agent from the commit in `packaging/pure.json`. `npm run package -- --dir` makes only the unpacked app. On Linux
`npm rebuild node-pty` comes first.

| System | Package |
|---|---|
| Windows (x64) | An installer for the user who runs it, without administrator rights |
| Mac (arm64, x64) | A disk image |
| Linux (x64) | An AppImage and a `.tar.gz` |

None is signed yet, so Windows and Mac warn before the first start. The app runs the agent inside it, unless
`PURE_STUDIO_AGENT` names another; it never takes one that is installed elsewhere, as the two have to fit. Both use the same
`~/.pure`. An installed app keeps its own data in `Pure Studio` in the system's folder for app data, apart from that of a
checkout, and removing it leaves both folders. `node test/installed.mjs <program>` tries a packed app.

The workflow `package` builds all of them on demand and keeps them with its run.

## How it fits together

| Part | Lives in | Job |
|---|---|---|
| Agent, tools, sessions, models | `pure-agent` | Does the work |
| Agents of other makers | their own programs, as the user installed them | Do the work of the tasks they are given |
| Windows, conversation, review, settings | this repository | Shows the work and asks the user |

The app is Electron with a React interface. It starts one `pure --rpc` process per open session and talks to it
in JSON lines over standard input and output. It does not import the agent's code.

| Folder | Holds |
|---|---|
| `src/main` | The window, one agent process per open task, the agents of other makers (`makers`) with what they have in common (`guests`) and the protocols they speak (`acp`, `codex`), a shell for each terminal, the web pages in the tabs and the tools with which an agent uses them (`browser`), the same for desktop programs (`computer`), git changes, the project's files, the app's own settings |
| `src/shared` | The protocol's types and the calls the window may make |
| `src/ui` | The interface, a folder per part of the window (below) |
| `test` | Tests; `fake-pure.mjs` stands in for the agent, `fake-acp.mjs` and `fake-codex.mjs` for those of other makers |

Inside `src/ui`:

| Folder | Holds |
|---|---|
| `state` | What the window knows and everything that changes it, in files that depend one way: `state`, `marks`, `processes`, `settings`, `tasks`, `view`, `messages`, `news`; `memory` beside them; the agents of other makers in `guests`, the one chosen for the next task in `chosen` |
| `talk` | The conversation. `thread.ts` builds it from the agent's lines |
| `compose` | The message box: files, commands, model, mode, context |
| `side`, `pane` | The sidebar; the pane on the right with files, terminals and web pages |
| `review` | The changes: comments, undo, commit |
| `crew` | The workers of a swarm and their picture |
| `memory` | What pure remembers, and what the agent would add to it: that is written down only on a click |
| `overview` | What a task stands on, made and still runs: a column where there is room, else a card |
| `start`, `settings` | The new-task page with its water; the settings pages |
| `code` | Code in colour |
| `parts` | Icons, menus, motion, the edge to drag: used everywhere, know nothing of tasks |

A web page in a tab is a process of its own that the main process holds (`src/main/web/pages.ts`): sandboxed, without Node
and without the window's bridge. It gets no permissions and downloads nothing. A page it opens for a sign-in is a tab
under the same rules, and the two can talk to each other. Cookies are kept apart from the window's, in the app's data
folder, and so are the addresses opened last, until both are cleared in the settings. A new page offers these addresses
and the servers that run on this computer (`src/main/web/local-servers.ts`): the system is asked for them, never the servers.

The board beside a conversation is plain data (`src/shared/board.ts`), drawn as SVG and kept in a file of the app's own for
each conversation. The agent reads it and draws on it with two tools (`src/main/board/board-tools.ts`). They run unasked, as they
reach nothing but that drawing. The window has the last word: what the user moves stays where the user puts it, and what the
agent draws is one step to take back. The agents of other makers do not have these tools.

A screen on the board is a page: a whole HTML document that the agent writes, shown in a sandboxed frame without scripts and
without the network. The agent changes one by replacing a few words of it, and leaves out where it goes: the app puts it beside
what is there. A double click, or the button at its name, shows it by itself: the board shows it as wide as there is room
(`src/ui/board/alone/`), with the same tools. One that works is used with the pointer that browses, and runs at an address of its
own (`src/ui/board/runs.ts`). The screens of one program are one page with one set of data (`src/shared/program.ts`): its script switches
between them, and the other pages show the same program begun at another screen (`of` and `start`). There is one copy of the code, so
a change shows in all of them. A link to a page that is a program of its own shows that one in the same place, also where the page is seen by itself or
a script sets the address, with a button that leads back step by step, and the board stays where it is; with any other tool it is seen as it is at that moment, and its parts can be picked. A static page,
without a script, a field or a link to another page, has nothing to run. The arrow keys turn to the page before and after. To browse
(`src/ui/board/tools.tsx`) is the pointer that picks nothing. What is clicked on in the conversation is gone to, with a frame
around it (`src/ui/board/asked.ts`). How a part of a page looks can be changed by hand
(`src/ui/board/properties/`): for this part alone it is written into the element, for all of its kind into the rule of their class.
The rest of the style sheet stays as the agent wrote it, as it may look for that text again.
What the agent leaves the user to set, such as an accent colour or how close things stand, it names with the page (`tweaks`): each is a
variable of `:root` or an attribute of the html tag, and its value stands there only (`src/shared/tweaks.ts`). A page that runs takes a new
value and goes on. The page moves beside the card meanwhile (`src/ui/board/beside.ts`).
A new page is to look like the project it is for. With the tool that draws, the agent is told what the project is, by the start of its
`README.md`, and how its screens look: by the start of its `DESIGN.md`, or, where there is none, by the colours, fonts and measures
that its style sheets define as custom properties (`src/main/project/project-look.ts`). They are read when a task's process starts.
What the user says about a place on the board is pinned there (`src/ui/board/comments/`) and kept in a file beside that of the board
(`src/main/board/comment-store.ts`). It goes to the agent with the next message, or stays for the user alone. A pin goes with the
element it was put on, found again by what it is and says (`spot.ts`). The agent answers there and says what is done with a third tool
(`src/main/board/comment-tools.ts`); it hears only of what was sent to it.
The numbers of a dashboard are not typed into the page. It names a file of the project, `<script type="application/json" data-file="sales.csv">`
(`src/shared/page-data.ts`), and the board puts what is in that file now into it whenever it is drawn or run
(`src/main/board/read-data.ts`, for CSV, TSV and JSON of up to 5 MB); the page reckons from there, and has no other way to the disk.
The user sees beside its name which files these are, their first rows, and the script that reckons (`src/ui/board/data/`).
An agent can't look at the page that it has made. So each page that it changes is run once out of sight (`src/main/board/see-pages.ts`),
under the same rules as in the window, and the answer to the agent says which errors its scripts had and what text it shows.
The pages of one size are slides: F5, or the button at a page's name, shows them one after the other on the whole screen, in the order
they are read (`src/ui/board/present/`). Each begins anew when it is turned to. The arrow keys turn, also from within a page, unless it
uses them itself; a click goes on where there is nothing to use. A page can have speaker notes, written by the agent or beside the page.
Alt+F5 presents with them: the audience gets a window of its own (`src/main/board/stage-window.ts`), on another screen where there is
one, and the app shows the notes, the next page and the time.
A page is saved as a picture, a PDF, a PowerPoint file or its HTML (`src/ui/board/saving/`), and all of them, in the order they are
read, as one PDF or PowerPoint file, as pictures or as web pages that lead to one another. A PDF is printed out of sight from the drawing that the picture is made of
(`src/main/board/print-pages.ts`), so its text is text.
In a PowerPoint file the plain text of a page is text that can be edited, over a picture of all the rest; its notes go along. Text that is
turned, cut off or in a drawing stays in the picture. On a computer without the fonts of the page its lines may break elsewhere.
What can be done with what is chosen is one table (`src/ui/board/deeds.ts`), for the menu of a right click and for the keys: copy,
duplicate, group, lock. What the user has locked stays as it is for the agent too.

The agent of a task can use the tabs of that task, and no others (`src/main/browser`): each agent process is given an MCP
server of the app, on this computer only and with a secret of its own, through pure's `--mcp-config`. It gets the page as
text and acts with real input, also in a tab out of sight, and a pointer of its own is drawn where it clicks. Files
stay the user's. Its tabs open behind what the user looks at and close when its turn is over, unless the user
has seen them or is to have them. In a tab of the user's it reads and takes pictures. Whatever acts there the app asks
about itself, in every mode of the task (`src/main/browser/lending.ts`); a yes is for that page and that turn. Where pure asks about the act anyway, its card names the tab, and the yes there
is for that one act (`once.ts`). While the user
is at work in a page the agent waits. A frame of another site is
read and used too, and what is done there is asked about as something at that site. A
click at a place of a picture is asked about with that part of the picture, and is for that picture alone. Looking at a page asks nothing;
opening one, clicking and typing ask as any other tool does in the mode of the task. In plan mode only opening one can be
asked for, each time, with a pure that knows `askInPlan`. A switch in the settings keeps
agents out of the browser.

An agent types no passwords. The user can save a login in the settings, and the agent can have it filled in: the app asks
each time, fills it in itself, and tells the agent only that it did. It does so only on the very site that it was saved
for (`https`, or this computer), and in no frame of or in another one. The logins are in one file, encrypted with
Electron's `safeStorage`; without it none is saved. What was filled in is taken out of every text on its way to the
agent (`src/main/browser/taken-out.ts`) and covered in every picture (`secrets.ts`). This keeps a password from the
model by what a page shows. It does not keep it from the site, which has it then and may send it anywhere or show it in
ways that nobody can tell, nor from commands that an agent runs on this computer with the rights of the user.

### Agents of other makers

opencode, Antigravity and Codex run as their makers' own, unmodified programs that the user has installed; nothing of
them comes with the app. opencode and Antigravity speak the [Agent Client Protocol](https://agentclientprotocol.com),
version 1 (`src/main/acp`); Codex speaks the protocol of its own `codex app-server` (`src/main/codex`).
`src/main/guests` presents either by the same lines as pure, so that the window does not know which it is: only what it
can do (`Guest` in `src/shared/protocol.ts`), and what it can't do is not offered. A maker is one record in
`src/main/makers/records.ts`: the program, what it speaks, how it says its version and whether somebody is signed in,
its own sign-in, and what its modes mean here. Whoever has no key for pure can begin with one of them on the first page.

- The app never asks for, reads, stores or passes on a token, a key or a file with one. The sign-in is the maker's
  program's: it opens the user's browser and keeps what comes of it. So is the sign-out, which counts for that program
  on the whole computer. The app sees a yes or a no.
- Variables of the environment whose names tell of a key, a token or an address of a service do not reach it.
- Every conversation begins in the mode that asks. A question is answered with an option that the agent offered: once in
  the first place, everything else in the second. A question that is not understood is shown as it is.
- opencode runs commands and edits files without asking unless it is told otherwise. Its process gets rules that make it
  ask before edits, commands, the web and the tools of MCP servers, also where the user's own settings allow them. Its
  sub-agents are off here: their questions do not come through its protocol, and the turn would wait for ever.
- Codex is told to ask, with a sandbox that only reads, whatever the user's own settings say. It can't be told to leave
  aside what these allow for good (`rules/*.rules`, MCP tools with `approve`): the mode says so where it is chosen.
- They are lent none of the app's own tools, neither the browser nor the programs, and so no saved login either.
- The app remembers which conversations it had with whom, in `guests.json` of its data folder: their names, not their
  words. These stay with the agent, which is asked for them when one is opened again.

Files that say "Pure" at the top have no React, no clock and no state, and are tested directly.

pure works with your own API key. The app itself has no account and no sign-in.

### Documents

A Markdown file of the project is read in the pane as a document (`src/ui/pane/paper/`): headings in the margin, links and pictures
of the project, tables over the window, comments on its words. It is edited there too (`paper/edit/`, with ProseMirror, loaded with the
first document that is edited). The file is the only store:

- `read.ts` keeps how each block, item and row stands in the file. `write.ts` gives that back letter for letter, and writes anew only
  what was changed, so an edit is a change of its own lines in git.
- `keeper.ts` writes 0.6 seconds after the last change, and only over the text that it was made from. When somebody else changed the file,
  the user says which text stays.
- `src/main/project/write-file.ts` keeps the line ends and the byte order mark, and refuses a file that is not UTF-8.
- A worker's copy of the project is only read.
- It can be saved as a PDF, a Word file (with `docx`, loaded with the first one) or a web page (`src/ui/saving/document/`). All three are
  made from the same tree that the window draws, with the pictures and diagrams in the file itself.
- One that the agent wrote has a card at the end of the turn, with its first heading (`src/ui/talk/after/new-documents.ts`).

## Order of work

1. Usable every day: tasks, changes, swarms, extensions, usage, speech. Built; in review.
2. A web page beside the conversation, a worktree per task, shortcuts one can change.
3. Installers, signing and updates.

## License

[MIT](LICENSE)
