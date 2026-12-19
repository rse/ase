
NEWS
====

ASE 2.1 to ASE 2.2
------------------

*ASE 2.2 brings the conversation with the agent tool and hand-drawn sketches right into the task
boards!*

The new **chat** command `ase chat` talks with the agent tool in a new or resumable named session,
and `ase task chat` talks directly about a task. Chats can optionally be **detachable**: they keep
running in the ASE service and replay their output on the next attach. Both **task boards** chat
about the selected task in an embedded terminal pane and also offer **board chats** not bound to any
task.

Tasks now carry **sketches** and **files**: each task gets a
[*SketchBook*](https://sketchbook.tools) drawing board, whose pages the agents see as SVG images,
and a new skill converts hand-drawn pages into clean SVGs. The web board additionally became
**touch-friendly**.

The **hint band** shows option aliases and defaults, the **statusline** the auto-compact window,
and the **cache controller** notifies about a big cache cooling down. The **skills** load optional
meta parts, tenets, and persona rules on demand, saving thousands of tokens per run.

The **tenets** gained 14 principles, lost their contradictions, and close with a register of when
they fall due. The **agents** got advisor model support and resilient fleets, and an outdated **ASE
service** refuses tool calls instead of running stale code.

#### Task Board Chats: Chat about tasks right inside the task boards

The key `x` of both task boards opens the detachable task chat about the selected task in a
resizable terminal pane below resp. beside the task plan, where `Alt`+`Y` moves the focus between
the task plan and the chat. Several boards share a chat, and its colors are toned onto the palette
of the board.

The new last view of both task boards shows the **board chats** with Claude, not bound to a task,
each running in a detachable session `board:<name>` of its own.

```text
ase task board --web
```

![Task Chat](pages/public/assets/screenshot-task-chat.png)

#### Context Sketches: Sketch concepts directly into your context

The new skill `ase-meta-sketch` allows you to connect [*SketchBook*](https://sketchbook.stools) to
your AI LLM context and directly sketch concepts into it. You also can export and imports pages, and
convert a hand-drawn page into a clean, high-fidelity SVG.

```text
/ase-meta-sketch open sk://user/test
Give me sk://user/test#1 as a plain TypeScript object type definition
```

![Context Sketching](pages/public/assets/screenshot-sketching.png)

#### Task Sketches: Sketch concepts directy into task attachments

The key `s` of both task boards opens the **task sketch** of the selected task: a *SketchBook*
drawing board in the book `sk://project/task-<id>`, which the terminal board opens in the browser
and the web board shows right inside its widened task dialog. The drawn pages are attached to the
task as SVG images, shown in its tab `▶ sketch`, and the agents working on it look at them.

The new skill `ase-meta-sketch` sketches concepts together with the agent outside of tasks, too,
exports and imports pages, and converts a hand-drawn page into a clean, high-fidelity SVG.

```text
ase task board --web
```

![Task Sketching](pages/public/assets/screenshot-task-sketch-1.png)
![Task Sketching](pages/public/assets/screenshot-task-sketch-2.png)

### FEATURES

-   **Agent Tool Chat**: `ase chat` chats with the agent tool in a new resp. a named session
    (`--session`), and `ase task chat` about a task in the session `task:<id>`.

-   **Detachable Chats**: `--detachable` runs a chat in a pseudo-terminal session of the service,
    detached via `Alt`+`X`, and ended via `--kill` resp. after its idle time (`agent.chat.idle`).

-   **Task and Board Sessions**: `ase chat --session` also accepts the sessions `task:<id>` and
    `board:<name>` of the task and board chats, e.g. to attach to them via `--detachable`.

-   **Task Chat in Task Boards**: the key `x` of both task boards shows the task chat in a
    resizable terminal pane of the task dialog, focused via `Alt`+`Y`.

-   **Board Chats View**: the new last view of both task boards shows the board chats with
    `claude`, not bound to a task, each a detachable session `board:<name>`.

-   **Neutral Chat Background**: `board.web.chat.ground` set to `neutral` gives the chat terminal
    of the web board a white resp. near-black background instead of the tinted blue one.

-   **Embedded Plan Editor**: the keys `e` and `N` of the terminal task board edit the task plan
    in an embedded editor with the key bindings of `board.tui.editor.keymap`.

-   **Aligned Task Boards**: both task boards access everything through the ASE service and
    behave alike in popups, notices, chat keys, and the restoring of unsaved drafts.

-   **Task Sketches**: the key `s` of both task boards opens a *SketchBook* drawing board per
    task, whose drawn pages are attached as SVG images and shown in the tab `▶ sketch`.

-   **Sketch Skill**: the new skill `ase-meta-sketch` sketches concepts together with the agent,
    and exports, imports, or converts its pages into high-fidelity SVG files.

-   **Task File Attachments**: tasks carry arbitrary text or binary files, managed via `ase task
    file`, `ase_task_file`, `ase-task-file`, and the tab `▶ files` of both task boards.

-   **Attachment Blobs**: the task store `ase` keeps binary and large text attachments as blobs in
    `TASK-<id>/` beside the plan file, and task plans may now take up to 16 MiB.

-   **Seen Image Attachments**: `ase_task_attachment` returns image attachments like sketch pages
    rasterized, so the skills look at them instead of reading their SVG markup.

-   **Plan Editing by Replacement**: the new MCP tool `ase_task_edit` changes single places and
    attachments of a task plan, without passing the complete plan.

-   **Touch-Friendly Web Board**: a finger drags tasks, scrolls lanes, and pinch-zooms the graphs,
    key hints become buttons, and the task dialog fits above the on-screen keyboard.

-   **Option Aliases in Bands**: the hint band shows the option aliases and option defaults of
    a skill, and the synopsis form offers the option aliases as flags.

-   **Auto-Compact Window**: the statusline placeholder `%C` shows `<current>/<auto-compact>/<full>`
    tokens, and the bar of `%c` shades these three windows.

-   **Cache Notifications**: the cache controller takes the TTL and the cold restart causes from
    Claude Code, and notifies natively about a big cooling cache (`agent.cache.notify`).

-   **Change Set Attachment**: `ase-repo-task --changeset` attaches the change set itself as a
    snapshot to the derived task, so it travels along with the task.

-   **Line Range References**: clickable references also support line ranges like `<file>:<l>-<l>`,
    and `agent.open.file` set to `native` leaves files to the file viewer of Claude Code.

-   **Persistent Task Band**: the task band of `ase-task-edit --interactive` is kept with the
    conversation, so a resume, fork, rewind, or compaction brings it back.

-   **Resilient Plan Saves**: `ase-task-{grill,condense,reboot}` recover from concurrent changes
    of the same plan parts by reloading, re-applying, and saving again.

-   **Unattended Skill Runs**: the README tells how to run ASE skills unattended in a `/loop` or
    a scheduled task through `Skill(...)` allow rules.

-   **Unchecked Agent Actions**: the agents log each action the auto mode of Claude could not
    check, and pass through `CLAUDE_CODE_DISABLE_UNCHECKED_ACTIONS_ERROR=1` to tolerate them.

-   **Advisor Model**: the new agent option `--advisor` selects the advisor model of `claude`,
    also per `Effort:` size like `--model`, e.g. to stay one tier above the model.

-   **Robust Agent Fleets**: fleets retry failing agent starts, store locks are awaited longer,
    and `--timeout` again limits the entire processing of a task.

-   **Automatic Approach Round**: the new option `--approach-auto` of the edit skills
    auto-chooses the recommended approach, without implying `--grill` like `--grill-auto`.

-   **Faster Plan Proofs**: `ase-task-prove` runs the witnesses of all verification claims
    together, needing 2+n instead of 3n test runner starts.

-   **Inline Images in More Terminals**: inline images, diagrams, and thumbnails are also shown
    in iTerm2 3.5+ and WezTerm, fitted to the actual pixel size of the terminal cells.

-   **Flicker-Free Terminal UIs**: `ase man` and `ase config edit` render incrementally, so they
    no longer flicker in terminals without synchronized output, like tmux popups.

-   **Leaner Skill Context**: the skills load optional meta file parts, operation-specific tenets,
    and only the persona rules of the active style on demand, saving up to 11k tokens per run.

-   **Sharpened Tenets**: 14 further tenets, resolved contradictions, and a closing TRIGGERS
    register per tenet set, naming the moments of the work at which each tenet falls due.

-   **Outdated Service Detection**: a service whose ASE code got updated refuses its tool calls
    with a hint to `ase service restart`, and the agents claim no tasks meanwhile.

-   **Role Overview**: README and website address Requirements Engineers, Software Architects,
    and Software Developers, with an overview of their main skills and entry points.

### INCOMPATIBILITIES

-   **Task Board Options**: the options `--text` and `--agent-relay` of `ase task board` were
    removed, as the terminal board now accesses everything through the ASE service.

-   **Task Plan Editing**: the keys `e` and `N` of the terminal task board no longer run
    `$EDITOR`, but the embedded editor (see `board.tui.editor.keymap`).

-   **Chat Prerequisites**: detachable chats and the chats of the task boards require the
    optional dependency `node-pty` and a `project.service.auth` other than `none`.

-   **Band Keys**: `PgUp`/`PgDn` replace `b`/`f` in the intent band, synopsis form, and manpage
    browser, and `ESCAPE` closes them.

-   **Statusline Tokens**: `%C` now shows the three token counts `<current>/<auto-compact>/<full>`
    for Claude Code (instead of two).

-   **Outdated Service**: after an update of ASE, a still running ASE service refuses all tool
    calls until it is restarted via `ase service restart`.

-   **Sketch Prerequisites**: the task sketch requires the tool `sketchbook` of *SketchBook*
    1.0.0+ on the service host, else the sketch tab is read-only and marked `(RO)`.

-   **Attachment Blobs**: the task store `ase` stores binary and large text attachments in the
    directories `TASK-<id>/` beside the plan files, so version them along with the plans.

ASE 2.0 to ASE 2.1
------------------

*ASE 2.1 sharpens the planning and improves the daily work with the agent tool!*

The **grilling** became considerably smarter, by recommending the best answers and grilling even
fully automatically, and the new **configuration editor** `ase config edit` browses and edits the
entire configuration in a terminal UI (see the highlights below).

Task plans can now be **grounded** in the project artifacts and the Internet/Web already while
editing them, and a new skill reverse-engineers any **change set** (staged changes, a branch, or a
commit) into a task plan, precise enough for a re-implementation. Another new skill **proves** an
implementation against the verification claims of its plan, by running and, where meaningful,
falsifying the witness of each one.

A further new skill generates or updates the **agent guidance** `AGENTS.md` of a repository from
facts verified read-only against it.

When a session went wrong, another new skill **diagnoses** it, the current one or an earlier one
of Claude Code, Codex, or Copilot CLI, and reports what happened with transcript-cited evidence.

The **prompt cache** of Claude Code is now under control: its state is shown in the footer, big
idle caches are kept warm automatically, and you are asked before a prompt is sent into a big cold
cache. Markdown **tables**, which Claude Code draws vertically in too narrow terminals, are now
redrawn as readable records.

The **task boards** now keep their display state per user resp. per browser, and allow you to
resize their lanes. Finally, agent fleets can be isolated through their own per-user directories,
configuration scope, and working copies.

#### Smarter Grilling: Get the best answers recommended and grill fully automatically

The **grilling** became considerably smarter: every grilling table recommends the answer judged
best with a `★`, besides the current decision `⚑`. Hovering over a question resp. an answer
reveals its details and the rationale of the recommendation in a card.

The grilling can also run fully automatically by picking all recommendations, show the cumulative
change of the plan as a diff, and select the approach as its own round. A new **griller agent**
even grills the plans of the drafted tasks headless.

```text
/ase-code-edit --grill --ground new "ase hello" CLI command which prints "Hello World" in red
```

![Grilling table: answer rationale](pages/public/assets/screenshot-grilling-2.png)

#### Configuration Editor: Browse and edit the entire configuration in a terminal UI

The new **configuration editor** shows all configuration keys of **ASE** across all scopes in a
full-screen terminal UI: the *parameter view* lists all keys with their effective values and the
scopes supplying them, while the *scope view* shows the configuration of each scope as a tree.

Every key is explained in an information box, a legend explains the styles of the keys and values,
and edited values are stored immediately on any writable scope.

```text
ase config edit
```

![Configuration editor: scope view](pages/public/assets/screenshot-config-edit-1.png)

### FEATURES

-   **Prompt Cache Controller**: the cache state is shown in the footer, big idle caches are
    auto-warmed, and cold sends are confirmed (`agent.cache.*`, `/ase-mods-auto-warm`).

-   **Readable Vertical Tables**: tables drawn vertically by Claude Code in too narrow
    terminals are redrawn as records with aligned keys and hanging-indented values.

-   **Grounded Plan Editing**: `ase-task-edit --ground` grounds the plan in the project
    artifacts and the Internet/Web, for its generation, its refinements, and its approach round.

-   **Change Set to Task**: `ase-repo-task` reverse-engineers the staged or unstaged changes,
    a branch (`--branch`), or a commit (`--commit`) into a new task plan.

-   **Implementation Proof**: `ase-task-prove` runs and falsifies the witness of each
    verification claim of a plan and persists a `PROVEN` / `NOT PROVEN` proof ledger.

-   **Agent Guidance Files**: `ase-repo-agents` generates a missing or updates an
    existing `AGENTS.md` from facts verified read-only against the repository.

-   **Session Diagnosis**: `ase-help-diagnose` diagnoses an agent session along several
    dimensions, backed by `ase util session` resp. the MCP tool `ase_session`.

-   **Configuration Editor**: `ase config edit` opens a terminal UI with a parameter view
    and a scope view, storing edited values immediately on any writable scope.

-   **Recommended Answers**: grilling tables mark the answer judged best with `★`, besides
    the current decision `⚑`, and unaddressed `ase-task-grill` questions accept it.

-   **Answer Details**: hovering over a question resp. answer of a grilling table reveals
    its `WHAT:` details and `WHY ★:`/`WHY NOT ★:` rationales in a card.

-   **Automatic Grilling**: `ase-task-grill --auto` and `ase-{code,spec}-edit --grill-auto`
    pick every `★` answer instead of asking.

-   **Grilling Diff**: `ase-task-grill --diff` shows the cumulative change of the plan by
    all grilling rounds as a unified diff, e.g. to review the `--auto` answers.

-   **Approach Round**: `--approach` of `ase-{task,code,spec}-edit` now runs as a grilling
    round of 1-4 approach questions, standalone or in front of the regular rounds.

-   **Focused Grounding**: `--ground` of `ase-{code,spec}-edit` and `ase-task-implement` grounds
    the entire operation per `WHAT`/`HOW`/`WHEN` dimension, focused on rare and outdated terms.

-   **Plan Grilling Agent**: `ase agent griller` grills the plans of the `DRAFTED` tasks
    assigned to it via `ase-task-grill --ground --auto`, and puts them back unassigned.

-   **Per-User Directories**: `ASE_CONFIG_DIR` and `ASE_STATE_DIR` relocate the per-user
    configuration resp. state directory, e.g. for an agent fleet.

-   **Override Scope**: with `ASE_CONFIG_DIR` set, `$ASE_CONFIG_DIR/override.yaml` provides the
    read-only configuration scope `override` between the `task` and `session` scopes.

-   **Agent Working Copy**: `-C|--cwd <dir>` of all agents runs the agent tool in another
    working copy, e.g. a persistent clone per agent of a fleet.

-   **Board Display State**: the task boards keep their display state per user (terminal)
    resp. per browser (web), applied live to all other open boards.

-   **Resizable Board Lanes**: `+`/`-` resize and `0` resets the task board lanes, while the
    web board additionally offers grip bars for resizing by dragging.

-   **SpecBook Omit, Fetch, Search**: `ase spec export|preview --omit` leaves out aspects,
    `--fetch` controls the fetching of remote schemas, and `ase spec search` finds schemas.

-   **Statusline Context Tokens**: the placeholder `%c` now appends the current context
    tokens, and the statusline refreshes periodically (`ase setup statusline activate`).

### INCOMPATIBILITIES

-   **Configuration Editor**: `ase config edit` now opens the terminal UI, while the former
    `$EDITOR`-based editing of a scope file moved to the key `e` of its scope view.

-   **Ground Option**: `--grill-ground` of `ase-{code,spec}-edit` is now `--ground` (still
    `-G`), and the short option of `--ground` of `ase-meta-{eli5,proximity,quotes}` is now `-G`
    (instead of `-g`).

-   **Approach Option**: the short option of `--approach` of `ase-{task,code,spec}-edit` is
    now `-A` (instead of `-a`), as `-a` now selects `--grill-auto` in `ase-{code,spec}-edit`.

-   **Board Display State**: a `.ase/board.yaml` of the project is no longer used and can be
    removed, as the display state is now kept per user resp. per browser.

ASE 1.0 to ASE 2.0
------------------

*ASE 2.0 is a major step forward!*

The essential ad-hoc prompt and task plan **grilling** became an all-in-one compact view, with
numbered questions and lettered answers, replied to with short responses like `1A 2c`, and
optionally even clickable.

The **task format** was revamped with lifecycle models, extended frontmatter, attachments,
dependencies, and the **task store** was revamped into service which can persist tasks as Markdown
files locally or remote, or as GitHub, GitLab, or Gitea issues. New **task boards** in the terminal
(TUI) and the browser (WUI) allow you to show and manipulate all tasks live.

The new **autonomous agent** facility can drive the tasks headless from planning over implementation
and qualification to integration. You can even define your own agents with just a few lines of YAML
or TypeScript.

Finally, new skills **merge branches**, **resolve conflicts**, **estimate efforts**, and **research
topics**, and many more.

### FEATURES

-   **Task Lifecycle Models**: `project.task.lifecycle` selects the `solo` (default),
    `team`, or `enterprise` model, and `ase-task-status` gets or sets the status of a task.

-   **Task Plan Format**: task plans now carry `Type:`, `Assignee:`, `Group:`, `Phase:`,
    `After:`, and `Tags:` keys, checkbox-state bullet points, and attachments.

-   **Task Ids**: `project.task.idscheme` selects the scheme of new task ids
    (`slug`, `seq:FOO-%03d`, or `any`), allocated via `ase task newid`.

-   **Task Store**: `ase task store` serves the task plans of all projects through a REST
    API, persisted as files or as GitHub, GitLab, or Gitea issues (`project.task.store.url`).

-   **Task Board**: `ase task board` shows all tasks live as cards in lanes, a dependency
    graph, and an agents view, in the terminal, the browser (`--web`), or as text (`--text`).

-   **Task Board Actions**: the task boards create (`N`), delete (`D`), transfer (`T`),
    edit by prompt (`E`), and request processing (`R`) of tasks, filtered via `/`.

-   **Change Set Flow**: the `Source:`, `Changeset:`, and `Target:` keys route a change
    set, created by `ase-task-implement` and delivered by the new `ase-task-integrate`.

-   **Implementation Drafts**: `ase-task-implement --draft` persists the change set as a
    draft attachment of the task, and both skills keep a change set snapshot attachment.

-   **Approach Selection**: `ase-task-edit`, `ase-code-edit`, and `ase-spec-edit
    --approach` propose alternative approaches, and accept a bare analyzer issue id like `P1`.

-   **Effort Estimation**: `ase-task-estimate` estimates the effort of tasks as T-shirt
    sizes `XS` to `XL` in the `Effort:` key, and `--calibrate` checks it against finished tasks.

-   **Task Research**: `ase-task-research` researches a topic via Web search plus project
    grounding into a `research` attachment, with `--refine` also refining the plan.

-   **Usage Accounting**: `ase-task-assign` assigns a task, and on self-assignment accounts
    the AI time, tokens, and costs of the session (via `ase setup telemetry activate`).

-   **Autonomous Agents**: `ase agent {planner,implementer,qualifier,integrator}` drive the
    `enterprise` lifecycle headless, and `ase agent {editor,estimator,researcher}` process requests.

-   **Agent Management**: each agent runs via `ase agent <kind> start|status|log|stop`,
    and `ase agent fleet init|start|status|log|stop` supervises a fleet of `.ase/fleet.yaml`.

-   **Agent Definitions**: `.ase/agents/<kind>.{yaml,ts,js}` define custom agent kinds
    with hooks, and `ase agent adhoc` runs an agent configured entirely by options.

-   **Agent Relay**: `ase agent relay` passes the live state, logs, and usage of all agents
    to the task boards, and `ase task request` attaches processing requests to tasks.

-   **Branch Merging**: `ase-repo-merge` merges a branch (`--mode merge|rebase|squash`),
    resolving conflicts semantically.

-   **Conflict Resolution**: `ase-repo-resolve` resolves the conflicts of an in-progress
    merge, rebase, cherry-pick, revert, or stash apply without losing any change.

-   **Review Scopes**: `ase-repo-review` additionally reviews a branch (`--branch`), a
    commit (`--commit`), or unstaged changes (`--unstaged`), and exhaustively (`--thorough`).

-   **Change-Restricted Analysis**: `ase-code-analyze` and `ase-code-lint` restrict
    themselves to changed files via `--staged` and/or `--unstaged`.

-   **Grilling Lenses**: `ase-task-grill` supports `--perspective`, `--ground`, `--focus`, and
    `--until` (resp. `--grill-*` in `ase-{code,spec}-edit`) and batch grilling.

-   **Clickable Grilling**: questions and answers of the grilling table are clickable
    (requires `CLAUDE_CODE_ENABLE_FUNCTION_HOOKS=1`, set by `ase setup install`).

-   **D2 Diagrams**: `ase util diagram --lang d2` renders also *D2* diagrams.

-   **Server Operation**: `ase service`, `ase task store`, and `ase agent relay` support
    `start --foreground` and a `log [-n <lines>] [-f]` sub-command.

### INCOMPATIBILITIES

-   **Node.js**: the `ase` tool now requires Node.js 22.18.0 or newer.

-   **Update**: run `ase setup update` once, as it now auto-detects the scope
    (`local`, `project`, or `user`) of your existing plugin installation.

-   **Renamed Skills**: `ase-meta-{review,diff,changelog,commit}` are now
    `ase-repo-{review,diff,changelog,commit}`, and `ase-code-dissect` is now
    `ase-repo-dissect`.

-   **Removed Skills**: `ase-code-{craft,refactor,resolve}` are gone: use
    `ase-task-edit [--mode craft|refactor|resolve] [--approach]` (planned) or
    `ase-code-edit [--approach]` (one-shot) instead.

-   **Removed Skill**: `ase-task-preflight` is gone: use `ase-task-implement
    --draft` instead, and deliver the draft via `ase-task-integrate --draft`.

-   **Renamed Option**: `ase-task-edit --dry`/`-d` is now `--unverified`/`-u`.

-   **New Task Ids**: `ase-task-edit` now allocates a new task id for a new
    plan instead of planning under the `default` task.

-   **Worktree Option**: `--worktree`/`-w` of `ase-task-implement`, `ase-code-edit`,
    and `ase-spec-edit` now requires a worktree *name* (`ase-{code,spec}-edit`
    additionally accept `name:branch`).

-   **Next-Step Token**: the `PREFLIGHT` token of `--next` is now `DRAFT`.

-   **Grilling Replies**: questions are now numbered `1`, `2`, ... and answers
    lettered `A`, `B`, ..., so reply with short responses like `1A 2c`
    (instead of `Q1:A1`).

-   **Grilling Rounds**: `--grill-rounds` resp. `--rounds` is now a *maximum*,
    as grilling stops early once all `MUST` points are clear (see `--grill-until`
    resp. `--until`).

-   **Review Severity**: an explicit `ase-repo-review --severity` now wins over
    the boxing, while the new default `AUTO` keeps `MEDIUM` under `grey` boxing.

-   **CLI Utility Commands**: `ase {meta,compat,diagram,worktree,mint,metric}`
    moved to `ase util {meta,compat,diagram,worktree,mint,metric}`: adjust your own
    skills, scripts, and `Bash(ase meta *)` permissions accordingly.

-   **Task Listing**: `ase task list` now excludes the finished tasks by default
    (use `--exclude none` to see them).

-   **Task Plans**: 1.0 task plans are migrated on load: `Properties:` becomes
    `Tags:`, and `Status:` values are mapped onto the lifecycle model
    (`project.task.lifecycle`, default `solo`), e.g. `COMPLETED` onto `CLOSED`.

-   **Task Configuration**: `project.artifact.task.{basedir,files}` were replaced
    by `project.task.store.url` (e.g. `ase:./.ase/task`), and are migrated in place.

-   **Legacy Task Files**: the automatic migration of pre-1.0 task files
    (`<basedir>/<id>/plan.md`) was dropped: migrate them with ASE 1.0 first.

-   **User State**: the per-user state moved from `~/.ase` to the per-OS state
    directory (e.g. `~/Library/Application Support/ase` on macOS), so a stale
    `~/.ase` can be removed, and no longer makes your home directory a project root.

-   **Tool Documentation**: `docs/usage-tool.md` was replaced by Unix manual pages,
    viewable via `man ase` or `ase man [<command> ...]`.

