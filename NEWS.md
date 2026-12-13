
NEWS
====

ASE 2.1 to ASE 2.2
------------------

*ASE 2.2 brings the conversation with the agent tool right into the task boards!*

The new **chat** command `ase chat` talks with the agent tool in a new resp. a named session,
which every later chat under the name resumes, and `ase task chat` talks about a task in a session
of its own. Such chats can even be **detachable**: they keep running in the ASE service while no
terminal is attached, and show their entire output again on the next attach.

Both **task boards** now chat about the selected task in a terminal pane right inside its task
dialog, and a new view offers **board chats**, not bound to any task. The terminal task board also
edits the task plan in an embedded editor, like the web board, and both boards now behave alike.

The **hint band** of a typed skill command additionally shows the option aliases and option
defaults of the skill, the **statusline** shows the auto-compact window of Claude Code, and the
**cache controller** notifies natively about a big cache cooling down. Finally, the task band of
`ase-task-edit --interactive` is kept with the conversation, and plan saves recover from
concurrent changes on their own.

The **skills** also start considerably leaner: they load the optional parts of the shared meta
files, the operation-specific tenets, and the persona rules of the active style only on demand,
which saves several thousand tokens of context per skill run.

#### Agent Tool Chats: Chat in named, resumable, and detachable sessions

The new command `ase chat` runs the interactive agent tool in a new, unnamed session, resp. in a
named session, which is resumed if it exists, else created, so the conversation continues where it
ended. The new command `ase task chat` chats about a task in the named session `task:<id>`, with
the task as the active task.

With `--detachable`, the chat runs in a pseudo-terminal session of the ASE service: `Alt`+`X`
detaches it, a later chat attaches to it again, and it ends via `--kill` or after its idle time.

```text
ase chat --detachable --session review
```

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

-   **Flicker-Free Terminal UIs**: `ase man` and `ase config edit` render incrementally, so they
    no longer flicker in terminals without synchronized output, like tmux popups.

-   **Leaner Skill Context**: the skills load optional meta file parts, operation-specific tenets,
    and only the persona rules of the active style on demand, saving up to 11k tokens per run.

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

