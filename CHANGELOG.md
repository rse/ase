
ChangeLog
=========

2.2.3 (2026-12-28)
------------------

-   FEATURE [code, docs]: Voice Dictation in the Chats of the Task Boards
    Chats with `claude` started by the task boards now offer its voice dictation, unless its settings
    disable it, or on Linux without a sound device or WSLg. Both the tap (default) and hold mode are
    supported, by the key (`Space`, or the one bound to `voice:pushToTalk`) or by clicking a new
    microphone button (web board) resp. button `●` (terminal board) for starting and stopping it.

-   FEATURE [code, docs]: Pasting Images into the Chats of the Web Task Board
    An image (PNG, JPEG, GIF, or WebP, up to 16 MiB) pasted or dropped into a chat of the web task
    board is now attached to its prompt, even if the browser runs on another machine.

-   IMPROVEMENT [code, docs]: Task Implementation Without Git Repository
    `ase-task-implement` now implements directly in the current directory if there is no Git
    repository or no commit yet, instead of stopping with an error. A separate worktree, branch, or
    attachment as the location of the change set still requires a Git commit.

-   IMPROVEMENT [code, docs]: Agent Hook "settle" Decides on Failed Preparing and Finishing
    For `phase` agents, the hook `settle` now also decides on tasks whose preparing or finishing
    failed or timed out, and receives the cause of the failure, e.g., to hand them over to a human.

-   IMPROVEMENT [code, docs]: No Startup Banner on Resumed Sessions
    The ASE startup banner is no longer shown again when an existing session is resumed, as was
    already the case for forked and compacted sessions.

-   IMPROVEMENT [code, docs]: Opening Links in the Chats of the Web Task Board
    A click or tap on a web link in a chat of the web task board now opens it in a new tab of the
    browser, instead of the agent tool opening it on the machine it runs on.

-   IMPROVEMENT [code]: Single Preview of Pasted Images in the Chats of the Web Task Board
    An image pasted into a chat of the web task board is now previewed only once, by ASE, as the
    additional thumbnails of Claude Code are off by default (`CLAUDE_CODE_IMAGE_THUMBNAILS=0`).

-   BUGFIX [code]: Agent Change Sets of Projects Ignoring `.ase`
    Agents can now commit, stage, and attach the change sets of projects whose `.gitignore` lists
    `.ase`, where `git add` failed before.

-   BUGFIX [code]: No Image Data as Text in the Chats of the Web Task Board
    An image shown in a chat of the web task board no longer occasionally spills parts of its raw
    data as text into the chat, as its data is now passed to the terminal emulator uncut.

-   BUGFIX [code]: Thumbnails of Pasted Images below a Custom Temporary Directory
    The thumbnail of a pasted image no longer stays at "loading" if `TMPDIR` points to a custom
    directory, as the image is now searched below `CLAUDE_CODE_TMPDIR`, `TMPDIR`, and `/tmp`.

-   BUGFIX [code]: Thumbnails of Pasted Images Still Being Written
    The thumbnail of a pasted image no longer ends at "no preview" if the image is still being
    written, as the temporary file Claude Code writes first is now ignored.

-   BUGFIX [code, docs]: Stable `Modified` of Task Plans in Issue Trackers
    With the GitHub, GitLab, and Gitea task stores, `Modified` of a task plan no longer changes on
    every comment or label change, which let its attachments look outdated at once. It is now kept in
    a hidden marker of the issue body, with the update time of the issue as the fallback.

-   BUGFIX [code, docs]: No "No Plan Exists" Hint on Unreachable Task Store
    `ase-task-view` no longer claims that no plan exists if the plan could not be loaded, e.g., on a
    connection, authentication, or rate limit error of the task store, but hints to resolve the
    error and retry, so an existing task is not created a second time.

-   BUGFIX [code, docs]: Switching the Task Id Scheme on an Already Configured Issue Tracker
    `ase task idscheme "seq:#%d"` no longer fails if `project.task.store.url` already selects a
    GitHub, GitLab, or Gitea task store while the task id scheme is still, e.g., `slug`. The error
    message on such a rejected task id scheme now names this command.

-   BUGFIX [code, docs]: Clear Refusal of Too Large Attachments in Issue Trackers
    With the GitHub task store, an attachment exceeding the 262144 bytes of an issue comment is now
    refused before any upload, naming its encoded size and this limit. With the GitLab and Gitea
    task stores, a refusal is no longer retried. The ASE-native task store is unaffected.

-   UPDATE [docs, infr]: Upgraded NPM Dependencies
    Upgraded `diff` to 10.0.1 and `@fontsource/dejavu-mono` to 6.0.0 in `tool/`, plus minor or
    patch updates of further dependencies in `tool/` and `pages/`.

-   UPDATE [infr]: No Outdated `webdav` in Transitive NPM Dependencies
    Upgraded `json-asty` to 1.4.1 in `tool/`, which no longer pulls in the unsupported `webdav`
    4.11.5, and hence avoids its deprecation warning during the installation of ASE.

2.2.2 (2026-12-23)
------------------

-   FEATURE [code, docs]: Best-of-N Implementation with Competing Candidates
    `ase-task-implement --candidate` stores competing implementations as attachments, and the new
    skill `ase-task-compete` proves, reviews, and ranks them, and promotes the winner. The agents
    automate this with `implementer --mode compete` and `qualifier --mode select`.

-   FEATURE [code, docs]: Parallel Agent Tool Invocations via Agent Hook
    The new hook `fanout` of agent definitions replaces the single agent tool invocation of a job by
    multiple parallel ones, each with its own prompt and model. The job continues, including its
    follow-up prompts, once all of them ended and at least one of them succeeded.

-   IMPROVEMENT [code]: Immediate Skill Option Errors and Manual Pages
    Under Claude Code, a typed skill command with invalid options or with `--help` is now answered
    by the new skill check mod ahead of the skill, through the same `ase_getopt` MCP tool, but
    without any model turn. Other commands and agent tools still parse options in the skill.

-   BUGFIX [code]: No Dropped Skill Output Before Tool Calls
    `ase-code-insight` and `ase-code-explain` now gather all facts and render a text diagram first,
    and then output all sections in a single reply, as Opus dropped sections due before a tool call.
    `ase-meta-why` states the problem first and investigates with tools under `--ground` only.

-   IMPROVEMENT [code]: Bounded Web Access of Component Discovery and Evaluation
    `ase-arch-discover` and `ase-meta-evaluate` now limit the searches of their Web search
    sub-agents and no longer let them fetch individual pages, as this multiplied the costs. The
    explicitly requested grounding of `ase-meta-evaluate --ground` is unchanged.

-   IMPROVEMENT [code]: Clearer Table of Diff Summary
    `ase-repo-diff` now shows intent groups in the columns `INTENT` (type, keywords, and changes),
    `CHANGES` (files with their changes, grouped by common directories), `WHAT` (one sentence on the
    user-visible effect), and `HOW` (one sentence on the implementation).

-   IMPROVEMENT [code]: Bordered Vertical Tables
    Tables which Claude Code draws vertically in a too narrow terminal are now redrawn as records
    inside a border, with joined lines between them, instead of borderless records.

-   BUGFIX [code]: No Stray Border Lines Below Vertical Tables
    The border of a vertical table no longer runs through the following output once the top of the
    table is scrolled out of view, as it is now drawn per record instead of as an absolute overlay.

-   BUGFIX [code]: No Truncated Meta Files in Generated Workflow Skills
    Skills generated by `ase-meta-workflow` now load the meta files through three `ase util meta`
    commands instead of a single one, whose output exceeded the limit of Claude Code and hence was
    cut to a short preview. Already generated skills have to be re-generated or adjusted.

-   UPDATE [infr]: Upgraded NPM Dependencies
    Upgraded `@rse/specbook` to 1.7.0 in `plugin/` and `tool/`, and `better-ink-ui` to 0.1.5 in
    `tool/`.

2.2.1 (2026-12-22)
------------------

-   FEATURE [code, docs]: Specification Grilling
    The new `ase-spec-grill` skill interviews the user about the open points of the specification
    which a later `ase-sync-reconcile -s SPEC -t CODE` would otherwise interpret, and clarifies them
    in it. It takes over the aspect `S10 COMPLETENESS`, which `ase-spec-lint` drops.

-   FEATURE [code, docs]: Task Plan Linting
    The new `ase-task-lint` skill, the `✓ LINT` task chat button, and the `ase agent linter` check a
    task plan strictly internally for its format, consistency, redundancy, traceability, and more,
    complementing `ase-task-grill`, and correct it, marking undecidable findings `[?]` for grilling.

-   FEATURE [code, docs]: Task Plan Clearing
    The new `ase-task-clear` skill resets the checkboxes, the non-`grilled:` tags, the undelivered
    change set attachments, the proof ledger, and a non-implementable status of a task plan, so
    `ase-task-implement` can run on it again after a previous implementation was discarded.

-   FEATURE [code, docs]: Grilling and Grounding for Reconciliation
    `ase-sync-reconcile` no longer raises ad-hoc questions: it resolves the open points of the drift
    best-effort and reports them as own decisions, asks them in regular grilling rounds under the
    new `--grill`/`-g` (`--grill-auto`/`-a`, `-r`, `-u`, `-p`), and grounds itself via `--ground`/`-G`.

-   IMPROVEMENT [code, docs]: Answer-Advised Grilling Questions
    Grilling tables now prefix a question with `◉` when its current decision `⚑` and its
    recommendation `★` sit on different answers, so it really gets answered. The grilling table
    mod colors the prefix red and keeps the questions aligned by padding unprefixed ones.

-   IMPROVEMENT [code]: Leaner Task Skill Context
    The task lifecycle models moved to `ase-format-task-lifecycle.md`, the task loading, saving,
    and next-step macros to `ase-common-task-{io,next}.md`, each imported only where needed, and
    `ase-task-edit` loads its issue, problem report, and `--interactive` steps on demand only.

-   IMPROVEMENT [code, docs]: Faster Task Plan Refinement
    `ase-task-edit` saves a refinement as literal replacements via `ase_task_edit` (with its new
    `base`, `render`, and `head` options), loads only the authoring form of a plan, and fetches
    its rendering only for display, where `ase_task_save` got the `head` option, too.

-   IMPROVEMENT [code, docs]: Faster Task Plan Implementation
    `ase-task-implement` loads its `branch:`, `attachment:`, `--review`, `--ground`, and next-step
    parts on demand only, sets the status via `ase_task_status`, persists checkboxes via
    `ase_task_edit`, and transfers change set diffs via the new `ase task attachment get|set`.

-   IMPROVEMENT [code]: Task Band Diff Colors
    The diff of the task band of `ase-task-edit -i` colors its changed lines and words with the
    RGB colors of the regular Claude Code diffs instead of ANSI-256 colors, so recolorings apply.

-   IMPROVEMENT [code]: No Banner after Compaction
    The `ase hook session-start` no longer shows the ASE banner after a compaction of the session,
    as it was already shown at its start, but still re-injects the ASE context into it.

-   IMPROVEMENT [code, docs]: Full Aliases with `ase-` Prefix
    The name of a full alias of `ase alias` can now start with `ase-`, like `ase-task-add` for
    `ase-task-edit`, as long as it is not the name of an existing ASE skill.

-   IMPROVEMENT [docs, othr]: Website and News for ASE 2.2
    `NEWS.md` and the website now highlight the task board chats, the context and task sketches,
    and further ASE 2.2 features with screenshots.

-   BUGFIX [code, docs]: No Task Attachments in Temporary Worktree Stores
    Inside a temporary worktree `.ase/worktree/.temp/<id>`, the configuration, the task store, and
    the service are now the ones of the owning working copy, so the change set attachments of
    `ase-task-implement` no longer land in a throw-away task store, while the file-related CLI
    commands and MCP tools (told by `ase mcp`) still operate on the files of the worktree.

-   BUGFIX [code]: Agents and Fleets Found under Another Locale or Time Zone
    `ase agent` now determines the start time of processes independent of the locale and time zone,
    so `status` and `stop` no longer report a running agent or fleet as not running. Stop running
    agents and fleets before updating, as their already recorded start times no longer match.

-   BUGFIX [infr]: Publishing Aborts on Failed Lint or Leak Scan
    The `publish` task now stops if linting or the `betterleaks` scan fails, instead of continuing
    with an unchanged version, and the scan ignores the local service state `.ase/service.yaml`.

-   UPDATE [infr]: Upgraded NPM Dependencies
    Upgraded the dependencies of `pages/`, `plugin/`, and `tool/`, among them `@d2lang/d2`, `shiki`,
    `marked`, `@hapi/hapi`, and `astro`.

2.2.0 (2026-12-19)
------------------

-   FEATURE [code, docs]: Task Sketch in the Task Boards
    The task dialog of both task boards opens a *SketchBook* drawing board per task via `s` on its
    last page (or a new empty one), whose drawn pages are attached as SVG attachments shown in one
    tab (in a dark theme inverted like in the editor), where the web board shows the board there,
    in its own color theme, in its widened task dialog through a proxy below `/sketchbook/`.

-   FEATURE [code, docs]: New Skill `ase-meta-sketch`
    The new skill `ase-meta-sketch` opens a *SketchBook* book for sketching concepts together
    with the agent, and exports, imports, or converts its pages into high-fidelity SVG, like the
    `/sketchbook` skill of *SketchBook*, but in the ASE skill conventions.

-   FEATURE [code, docs]: Task File Attachments
    Tasks carry arbitrary text or binary files as attachments of kind `file` (binary ones base64),
    listed, added, got, replaced, and deleted via the CLI `ase task file`, the MCP tool
    `ase_task_file`, the new skill `ase-task-file`, and the `▶ files` tab of both task boards, where
    task plans may now take up to 16 MiB (instead of the former implicit 1 MiB) in all requests.

-   IMPROVEMENT [code, docs]: Externalized Attachment Data
    The built-in `ase` task storage stores the data of non-text attachments as raw bytes and of
    text attachments over 256 KiB verbatim as content-addressed blobs in `TASK-<id>/` beside the
    plan file, referenced by `File:`, while all APIs keep seeing the data inline.

-   IMPROVEMENT [code, docs]: Read-Only Task Sketches
    Without `sketchbook`, or with attached sketch pages whose book `sk://project/task-<id>` fails
    the check of `sketchbook info --json`, the task boards offer no sketch editing (no `s`, key
    hint, or button) and mark the sketch tab with `(RO)`.

-   IMPROVEMENT [code, docs]: Task Sketches through the SketchBook CLI Only
    The task sketch reads the pages of its book through `sketchbook info --json` and `sketchbook
    export -f svg --json` (SketchBook 1.0.0), pinned by `--project-dir`, instead of the book files,
    and hence no longer requires a Git working copy.

-   IMPROVEMENT [code, docs]: Inline Images in iTerm2 and WezTerm
    Inline images, diagrams, and thumbnails are also shown in iTerm2 3.5+ (also inside tmux)
    and a local WezTerm, under the fullscreen rendering of Claude Code, and inside tmux only
    with its option `focus-events` not switched off, as Claude Code needs it.

-   IMPROVEMENT [code, docs]: Inline Images for the Actual Terminal Cell Size
    Inline images, diagrams, and thumbnails are fitted for the pixel size of the terminal cells
    reported by Claude Code (instead of assuming cells twice as high as wide), passed to the MCP
    tool `ase_rasterize` through its new parameters `cellWidth` and `cellHeight`.

-   IMPROVEMENT [code, docs]: App-Only MCP Tool `ase_alias_tuning`
    The MCP tool `ase_alias_tuning`, used by the Claude Code mod only, is marked app-only and
    hence hidden from the model, called by the mod via `$.mcp.call(..., { asApp: true })`, but
    only for Claude Code 2.1.353+ (as told by the MCP handshake, passed on by `ase mcp` to the
    service), and returns its result as typed `structuredContent`, too.

-   IMPROVEMENT [code]: Capped Prompt Cache Pings
    The auto-warm pings of the cache controller mod continue the conversation via
    `$.model.complete({ from })` with a reply token cap and a 60s time limit (instead of an
    unbounded fork), fall back to a fork where refused, and count a cap-cut reply as a ping.

-   IMPROVEMENT [code]: Structured Intent Matching
    The intent band mod asks for JSON objects in both stages and holds its fallback completion
    (without session context) to a JSON schema, restricting the selection to the known skill
    names, and retries without the schema where refused (like before Claude Code 2.1.333).

-   IMPROVEMENT [code]: Additional and Sharpened Tenets
    Added the tenets Least Astonishment, Document the WHAT and WHY, Acyclic Dependencies,
    Business/Technology Separation, Encapsulated Complexity, Dependency Reuse, Boundary Defense,
    Stop Digging, and Concern-Driven Content, and sharpened Clear Interfaces, Factual Locality,
    and Minimum Flags.

-   BUGFIX [code]: Sketchbook URLs in Final Message
    The skill `ase-meta-sketch` now shows the URI and URLs of an opened book only after reading
    its pages, so they land in the final message, as the agent tool may collapse text emitted
    between tool calls into a summary.

-   BUGFIX [code]: Contradiction-Free Tenets
    Resolved the contradictions and ambiguities among the tenets (Boy Scout Rule vs. Surgical
    Changes, interfaces vs. Behavior Preservation and YAGNI, rationales vs. No Fabrication, and
    the reconciliation of target-only content), and added a rule for operations of mixed kinds
    and the precedence of the operation-specific over the generic tenets on conflicts.

-   IMPROVEMENT [code, docs]: Tenet Triggers
    Every set of tenets closes with a TRIGGERS register, which maps the moments of the work
    (e.g., "before the first edit", "at an error path") to the tenets falling due at them,
    each with a concrete check of the situation instead of a restatement of the tenet.

-   IMPROVEMENT [code]: Further Tenets
    Added the generic tenets Justified Omission and Fail Loudly, the crafting tenets Baseline
    Hygiene and Search Before Building, and the resolving and refactoring tenet Close the Class.

-   IMPROVEMENT [code, docs]: Image Attachments Seen Instead of Read
    `ase_task_attachment` returns an `image/*` attachment (like a sketch page) rasterized as image
    with the verbatim texts of an SVG (its markup only with `raw`), and skills look at sketch pages.

-   CLEANUP [docs]: Flyer Images Renamed
    The README images `docs/presentation-N.png` are renamed to `docs/flyer-N.png`.

-   IMPROVEMENT [docs]: Widened Target Audience
    README and website address Requirements Engineers, Software Architects, and Software Developers,
    with a new role overview of their main skills and entry points and a reworded "Fit Check",
    and the package and plugin manifests carry matching keywords.

-   IMPROVEMENT [code, docs]: Plain Prompt Wording of the Skills
    The skills and shared meta files state their dialog, tenet, output, and sub-agent rules in
    plain wording instead of stacked emphasis, and the stale-draft hints name the removal of the
    draft and the reset of the plan checkboxes before re-running `ase-task-implement`.

-   BUGFIX [code]: Changed Image Attachments Shown Immediately
    The web board shows a changed image attachment (like a sketch page after leaving the sketch)
    right away in its still selected tab, instead of its stale cached image.

-   BUGFIX [code]: No Foreign Run Inferred from the Temporary Integration Worktree
    The skill `ase-task-integrate` no longer takes its own leftover temporary worktree as evidence
    of another running integration.

-   IMPROVEMENT [code, docs]: No Task Claims with an Outdated ASE Service
    The agents claim no task while the ASE service runs the code of before an update of ASE.

-   IMPROVEMENT [code, docs]: Refusal of Tool Calls to an Outdated ASE Service
    A service whose installed ASE code got rebuilt or updated since its start refuses all tool calls
    with an error asking for `ase service restart`, and its probes no longer keep it from idling
    out, while `ase mcp` announces a changed tool listing after every reconnect.

-   FEATURE [code, docs]: Attachments of Task Plans via `ase_task_edit`
    The MCP tool `ase_task_edit` adds and replaces single attachments of a task plan.

-   FEATURE [code, docs]: Task Plan Editing by Text Replacement
    The new MCP tool `ase_task_edit` changes single places of a task plan by literal, exactly-once
    text replacements in its frontmatter and body, without passing the complete plan, and saves it
    conditionally through the task store, retrying on a concurrent change, and `ase-task-grill` now
    saves its per-round plan updates partially through it.

-   FEATURE [code, docs]: Interactive Chat with the Agent Tool
    The new command `ase chat` chats with the agent tool in a new, unnamed session, resp. in a named
    session, which is resumed, else created, and the new command `ase task chat` chats about a task
    in the named session `task:<id>`, with the task as the active task.

-   FEATURE [code, docs]: Task Chat from the Terminal Task Board
    The key `x` of the terminal task board starts the task chat of `ase task chat` about the
    selected task with the agent tool of `$ASE_TOOL`, which takes over the terminal until it ends.

-   FEATURE [code, docs]: Detachable Chats with the Agent Tool
    The new option `--detachable` of `ase chat` and `ase task chat` (and the key `x` of the terminal
    task board) runs the chat in a pseudo-terminal session of the ASE service (on `node-pty`),
    detachable via `Alt`+`X`, ended via `--kill` resp. after the idle time of `--idle` resp. the new
    key `agent.chat.idle`, and requires `project.service.auth` other than `none`.

-   FEATURE [code, docs]: Task Chat in the Web Task Board
    The key `x` of the web board shows the detachable task chat in a resizable terminal emulator
    (`restty`) below resp. beside the task plan, where several clients share a chat at the smallest
    size, and a chat of Claude still working on a turn outlives its idle time until the turn is done.

-   FEATURE [code, docs]: Neutral Chat Background in the Web Task Board
    The new configuration `board.web.chat.ground` selects the background of the chat terminal of the
    web board: `tinted` (light resp. dark blue, the default) or `neutral` (white resp. near-black).

-   FEATURE [code, docs]: Task Chat and Editor in Windows of the Terminal Task Board
    The keys `x`, `e`, and `N` of the terminal board run the task chat and `$EDITOR` in emulated
    terminal panes (`@xterm/headless`) of the task dialog, like the web board, instead of taking over
    the terminal, focused via `Alt`+`Y`, and require `node-pty` and service authentication.

-   FEATURE [code, docs]: Board Chats View of the Task Boards
    The new last view of both task boards shows the board chats with `claude`, not bound to a task,
    each a detachable session `board:<name>` of the service, started via its new route
    `/board-chat/{name}`, and pushed to all boards over the event stream while running.

-   IMPROVEMENT [code, docs]: Task and Board Sessions in `ase chat`
    The option `--session` of `ase chat` also accepts the sessions `task:<id>` (with the task as
    the active task) and `board:<name>` (with `claude` only) of the task and board chats, e.g. to
    attach to them via `--detachable`.

-   IMPROVEMENT [code, docs]: Toned Colors of the Task Chats
    The task chats of both task boards quantize all colors of the agent tool onto a toned palette of
    the dim and accent colors of the board (via `quantone`, with the defaults of `ansi-quantone` and
    a guarded text contrast), inverted onto dark ones before their quantizing on a dark terminal
    resp. in the dark color theme of the web board (instead of a shader on its rendered pixels).

-   IMPROVEMENT [code, docs]: No SUSPEND Button in the Chat Button Bar
    The button bar of the task and board chats of both task boards no longer offers the button
    `SUSPEND`, as it did the same as the button `✕` (and `Alt`+`X`), which still suspend the chat.

-   IMPROVEMENT [code, docs]: Task Plan Editor of the Terminal Task Board
    The keys `e` and `N` of the terminal board edit the task plan in the editor pane with the
    embedded editor of `@rse/ink-editor` instead of `$EDITOR`, like the web board, with the key
    bindings of the new key `board.tui.editor.keymap` (`default` for VS Code, `vim`, or `emacs`).

-   IMPROVEMENT [code, docs]: Terminal Task Board as a Client of the ASE Service
    The terminal board (and its task viewer `--task`) accesses the task store and the agent relay
    exclusively through the board API of the ASE service, like the web board, and the options
    `--text` and `--agent-relay` of `ase task board` were removed.

-   IMPROVEMENT [code, docs]: Aligned Terminal and Web Task Boards
    Both task boards now behave alike: task actions are refused while moving a task, popups take all
    keys and are fully keyboard-operable, every action and cancellation is noticed, the chat is
    focused and resized by the same keys, unsaved drafts are offered for restoring (no longer used
    silently), and request names are checked by one shared module.

-   IMPROVEMENT [code, docs]: Option Aliases in the Hint Band and Synopsis Form
    The hint band of a typed skill command additionally shows the option aliases (with their
    expansions) and the option defaults of the skill, taken from the new MCP tool `ase_alias_tuning`,
    and the synopsis form offers the option aliases as flags in front of the regular options.

-   IMPROVEMENT [code]: One-Line Change Reports of Lint Skills under `--auto`
    Under `--auto`, the skills `ase-code-lint` and `ase-spec-lint` announce each applied correction
    directly before its edit with a one-line report `**<aspect>**: **<keywords>**: <summary>`,
    instead of a free-form explanation.

-   IMPROVEMENT [docs]: More Option Alias Examples
    The alias file example of `ase alias` additionally shows the option alias `--sweep` of the skills
    `ase-code-lint`, `ase-code-analyze`, `ase-spec-lint`, and `ase-repo-review`.

-   IMPROVEMENT [code, docs]: Line Ranges in Clickable References
    The references of `ase-mods-render-refs.ts` additionally support a line range like
    `<file>:<line>-<line>`, linked as a whole and opened at the first line of the range.

-   IMPROVEMENT [code, docs]: Cache Controller on Engine Cache Figures and Notifications
    `ase-mods-cache.ts` takes the TTL, expiry, and cold restart causes from the prompt cache figures
    of Claude Code instead of guessing them, and notifies a big cache cooling down without a coming
    auto-warm natively once per idle period, switchable via the new key `agent.cache.notify`.

-   IMPROVEMENT [code]: Hint Band and Thumbnails Without Fast Prompt Polling
    The hint band follows an accepted typeahead completion, a history recall, or an undo through
    the mod event `prompt.change` instead of polling the prompt every 100 ms, and the thumbnails
    follow the prompt edits and changes at once, polling only every second as a fallback.

-   IMPROVEMENT [code]: Band Keys via the Mod Event `ui.key`
    The intent band, synopsis form, and manpage browser take RETURN, the cursor, page, and deletion
    keys at the prompt via the mod event `ui.key` instead of a prompt held with a backslash, where
    PgUp/PgDn replace `b`/`f`, and ESCAPE closes them and the manual band (resp. aborts a field).

-   IMPROVEMENT [code, docs]: Native File Viewer for References
    The new value `native` of `agent.open.file` leaves the file references of
    `ase-mods-render-refs.ts` unlinked to the own file viewer of Claude Code beside the chat.

-   IMPROVEMENT [code, docs]: Auto-Compact Window in the Statusline
    As the used percentage of Claude Code counts against the auto-compact window since 2.1.336,
    `ase statusline` estimates this window: `%C` shows `<current>/<auto-compact>/<full>` tokens,
    and the bar of `%c` spans the full window with the shades `█`, `▒`, and `░` for these three,
    while Copilot keeps `<current>/<full>`, now with its `current_context_used_percentage`.

-   IMPROVEMENT [code, docs]: Option `--changeset` for `ase-repo-task`
    The new option `--changeset` of `ase-repo-task` attaches the change set itself, including its
    untracked files and narrowed to a given scope, as the change set snapshot (`kind="changeset"`)
    to the derived task, so the original change set travels along with the task.

-   IMPROVEMENT [code]: Flicker-Free Manpage Browser and Configuration Editor in tmux
    The terminal UIs of `ase man` and `ase config edit` now render incrementally with the late
    erasing of the terminal task board, moved as `lateErasing` into `ase-task-board-tui-model.ts`,
    so they no longer flicker in terminals without synchronized output, like tmux popups.

-   IMPROVEMENT [code]: Plan Saves Recover from Concurrent Changes
    `ase-task-grill`, `ase-task-condense`, and `ase-task-reboot` no longer fail when the plan was
    changed meanwhile in the same parts, but reload it, re-apply their change, and save it again,
    at most three times in total, reporting the recovery in their status line.

-   IMPROVEMENT [code, docs]: Unchecked Auto Mode Actions of Agents
    The agents log each action of Claude which its auto mode could not check (denied and, since
    Claude Code 2.1.337, failing the run) with its reason, and name the passed-through environment
    variable `CLAUDE_CODE_DISABLE_UNCHECKED_ACTIONS_ERROR=1`, which tolerates such actions.

-   IMPROVEMENT [code]: Tool Traits of the Function Hooks Module
    The tools `ase_mods_render_image`, `ase_mods_diagram`, and `ase_mods_grill_details` declare
    the traits `isReadOnly` and `isConcurrencySafe` (Claude Code 2.1.333), and `ase_task_band`
    the trait `isReadOnly`, so the engine treats their calls as changing nothing, resp. runs
    them in parallel.

-   IMPROVEMENT [code, docs]: Task Band Kept with the Conversation
    The task band of `ase-task-edit --interactive` is kept with the conversation (as a state
    value of the new mod contract `plugin/types/ase.d.ts`, with `lasts: "transcript"`), so a
    resume, a fork, a rewind, and a compaction bring it back, resp. close it again.

-   IMPROVEMENT [docs]: Unattended Skill Runs
    The README tells how to run the 30 *ASE* skills declaring `allowed-tools` unattended in a
    `/loop` or a scheduled task, which Claude Code (since 2.1.325) asks before, through
    `Skill(...)` allow rules, and that a full alias of `ase alias` reaches such runs as text only.

-   IMPROVEMENT [code]: Operation-Specific Tenets Loaded on Demand
    The operation-specific tenets moved out of `ase-tenets.md` into the meta files
    `ase-tenets-<kind>.md`, which the skills read only for the operation kind at hand, so
    `ase-code-edit`, `ase-task-edit`, and `ase-task-implement` load about 3k tokens less.

-   IMPROVEMENT [code]: Option-Dependent Meta Files of the Edit Skills Loaded on Demand
    The skills `ase-code-edit`, `ase-spec-edit`, and `ase-task-edit` read the meta files for
    grilling, approaches, grounding, and Git WorkTrees only under `--grill`/`--approach`,
    `--ground`, resp. `--worktree`, so a plain run loads 32-45 KB (8-11k tokens) less.

-   IMPROVEMENT [code]: Condensed Option Parsing Procedure
    The `getopt` procedure of `ase-getopt.md` no longer explains the option spec syntax for the
    `ase_getopt` call, which the tool itself handles, so every skill loads about 0.9 KB less.

-   IMPROVEMENT [code]: Optional Control Flow Parts Loaded on Demand
    The workflow constructs, the sub-agent dispatching rule, and the Git WorkTree sandbox rule moved
    out of `ase-control.md` into `ase-control-{workflow,subagent,worktree}.md`, imported only by
    the skills needing them, so every skill loads up to 2.5k tokens less (6.8 KB of 11.4 KB).

-   IMPROVEMENT [code]: Optional Skill Convention Parts Loaded on Demand
    The guidance hint levels, the step task tracking, the diagram rule, and the findings rule moved
    out of `ase-skill.md` into `ase-skill-{hint,tracking,diagram,findings}.md`, imported only by the
    skills needing them, and the dialog key/pad templates into `ase-dialog.md`, so a skill loads up
    to 4k tokens less (10.5 KB of 30.4 KB).

-   IMPROVEMENT [code]: Boxing Rules and Boxed Template Loaded on Demand
    The artifact boxing rules and the `ase-tpl-boxed` template moved out of `ase-skill.md` into
    `ase-skill-{boxing,boxed}.md`, imported only by the artifact-touching resp. boxing skills, so
    `ase-skill.md` shrinks from 19.9 KB to 15.4 KB and up to 21 skills load 4.6 KB less.

-   IMPROVEMENT [code, docs]: Persona Rules of the Active Style Only
    `ase hook session-persona` injects only the rules of the configured persona style (0.9-2.6 KB
    instead of 5.8 KB), and `ase-meta-config` reads all persona rules from `ase-persona.md` on a
    change of `agent.persona` within the session.

-   IMPROVEMENT [docs]: Condensed Agent Guidance
    The `AGENTS.md` shrank from 35 KB to 7 KB by condensing its repository layout into a map and
    its setup and CLI sections into pointers to the manual pages, saving 10k tokens per session.

-   IMPROVEMENT [code]: Task Listing Without Reading the Attachments
    The file task store lists a task plan by reading its file up to its first attachment only, and
    caches the entry by the inode, modification time, and size of the file, so large attachments
    no longer hold the store lock for seconds and starve the agents of a fleet.

-   IMPROVEMENT [code]: Abbreviated Commit Ids in the Attachment Tabs of the Task Boards
    The attachment tabs of both task boards abbreviate the full commit ids of the change set
    snapshot descriptions to 7 hex digits, like `base 0d1d966`, instead of cutting them off.

-   IMPROVEMENT [code]: Combined Positive Runs in Task Plan Proof
    The `ase-task-prove` skill now runs the test case witnesses of all verification claims together
    in one test runner invocation (twice) instead of twice per claim, so a proof needs 2+n instead
    of 3n test runner starts, falling back to the single runs if the combined runs are not all green.

-   BUGFIX [code]: References Relative to the Project Root
    The relative file references of `ase-mods-render-refs.ts` are additionally resolved against the
    project root, as a shell `cd` of the session moves only its working directory.

-   BUGFIX [code, docs]: Configured Project Id in the Task Boards
    The terminal, text, and web task boards show the configured `project.id` instead of the project
    directory basename, which orphans once the drafts and layout of the web board kept per project.

-   BUGFIX [code, docs]: Resilient Agent Branch Publishing and Fleet Startup
    A changeset branch moved on the origin meanwhile is rebased onto it and pushed again instead
    of being rescued, a preserved temporary directory is moved aside to `<name>.preserved-<time>`
    instead of blocking every start, and the fleet reports the error of a failed member.

-   BUGFIX [code]: Setup No Longer Masks Removal Failures
    `ase setup uninstall|update` skips the plugin, marketplace, and MCP server removals only if the
    agent tool reports them absent, so e.g. a broken Copilot marketplace no longer silently stays.

-   BUGFIX [code]: Task Chat of Claude Without `CLAUDEX_FLAGS`
    The task chat of Claude in the terminals of the task boards runs with the environment variable
    `CLAUDEX_FLAGS` unset.

-   BUGFIX [code]: Variadic Prompt of `ase task request`
    `ase task request` declares its prompt as a variadic argument Commander recognizes, so the
    prompt no longer fails with `prompt.join is not a function` and may consist of multiple words.

-   BUGFIX [code]: Centered Error Box of the Lanes View
    The error box of a failed board loading in the lanes view of the web board replaces the groups
    of a last loaded board, so it stays centered instead of sitting beside the first group.

-   BUGFIX [code]: Transient Store Lock Contention in the Web Board
    A failed background reload of the web board keeps the last board and is retried with a backoff,
    so a transient `ELOCKED` of the task store no longer shows as the error box of the lanes view.

-   BUGFIX [code]: Pruning of Empty Parent Maps on Configuration Deletion
    `ase config delete` and the MCP tool `ase_config_delete` prune the parent maps which became
    empty, so a `set` followed by a `delete` of the same key leaves the configuration file unchanged.

-   BUGFIX [code, docs]: Agent Status Ready After Interrupted Turns
    The new hook handler `ase hook interrupt`, wired to the Claude Code events `Interrupt` and
    `StopFailure`, sets `@ase_agent_status` to ready, as `Stop` fires on neither an `Esc` nor an
    API error and so left the tmux pane status at busy.

-   BUGFIX [code]: Chat Busy State via OSC 7501
    The busy state of a detachable chat of Claude follows its OSC 7501 status reports, else the
    glyph of its window title, so a title without glyph (in a terminal answering the OSC 7501 probe,
    or with the title mark turned off) no longer keeps the chat busy, beyond its idle time, forever.

-   BUGFIX [code]: No Double-Booked Usage from Claude Code Traces
    The OTLP ingress of the AI usage accounting skips the spans of Claude Code (which carry the
    GenAI usage attributes since 2.1.331), as its `api_request` events already book the usage, so
    an additionally exported trace no longer double-books it.

-   BUGFIX [code]: Git WorkTree Operations Outside the Sandbox
    As the Bash sandbox of Claude Code lets `git worktree add|move|remove` and commits in other
    worktrees fail since 2.1.323, the skills run exactly these Git commands outside the sandbox
    (via `dangerouslyDisableSandbox`), through a new rule of the shared `ase-control.md`.

-   BUGFIX [code]: No Vite Build Warnings on the Chat Glyph Fonts
    The Vite build of the web board declares the chat fonts under `/task-chat/font/` as external,
    as the service serves them at runtime, so the build no longer warns on their unresolved URLs.

-   BUGFIX [code]: No Deprecated `glob` on Installation
    The dependency overrides pin `glob` of `stylus` to 15.0.5 and `rimraf` of `typopro-web` to 6.1.5
    (with `glob` 15), so `npm install` no longer warns on the deprecated `glob` 13.0.6 resp. 13.0.7.

-   BUGFIX [code]: Longer Wait for the Lock of the File Task Store
    The cross-process lock of the file task store is awaited for up to 30 seconds instead of about
    10 seconds, so agents of a busy fleet no longer lose processing logs or fail their settling on
    `Lock file is already being held`.

-   BUGFIX [code]: Wait for the Lock of the Configuration Files
    The cross-process lock of a configuration file is awaited for up to two seconds instead of
    failing at once, so concurrent hooks, MCP tools, and agents no longer fail with
    `Lock file is already being held`.

-   BUGFIX [code, docs]: Fleet Startup Survives Transient Agent Failures
    An agent of `ase agent fleet start` failing to start is started again up to two more times,
    after a delay of 1 resp. 2 seconds, before the fleet stops all members again, so a transient
    failure like `ELOCKED` of a busy task store no longer aborts the entire fleet.

-   BUGFIX [code]: Wrapped Frontmatter Values in the Terminal Task Dialog
    The task dialog of `ase task board` wraps long frontmatter values like `Tags:` onto continuation
    lines indented under the value column, instead of cutting them off with an ellipsis.

-   REFACTOR [code]: Surface State of Terminal Task Board as Sub-Hook
    The surface state of `ase task board` (minimized lanes, collapsed phases, lane heights, and
    flags) and its persisting actions moved out of the overlong board state hook into a sub-hook.

-   FEATURE [code, docs]: Touch Gestures for Task Boxes of the Web Task Board
    In the task lanes view of the web board, a finger held still on a task box drags it onto
    another lane, a moving finger scrolls the lane and the board, and a double tap opens the task.

-   FEATURE [code, docs]: Key Hints as Buttons of the Web Task Board on Touch Devices
    On touch devices, the key hints of the web board and its task dialog are buttons acting like
    their key, the header carries theme and login URL buttons, and a finger scrolls resp. focuses
    the task chat.

-   IMPROVEMENT [code, docs]: Task Dialog Fitting Above the On-Screen Keyboard
    While a text field has the focus, the task dialog of the web board fits into the part of the
    page left by the on-screen keyboard, keeping the editor cursor in view, and the task chat is
    shown beside the task plan already from a window width of 1024 pixels (an iPad in landscape).

-   FEATURE [code, docs]: Pinch Zoom of the Graph Views of the Web Task Board
    The task graph and the agent graph of the web board are panned by one finger and zoomed by two
    fingers, and a double tap opens a task resp. shows an agent.

-   FEATURE [code, docs]: Advisor Model Selection of Agents
    The new agent option `--advisor` selects the advisor model of `claude`, either one model or
    `<size>=<model>` pairs per `Effort:` size like `--model`, so the advisor can stay one tier
    above the model of each task size, also as a key of the fleet section `default`.

-   BUGFIX [code]: No Unscaled Badges of Zoomed Graph Nodes in WebKit
    The pulse rings, hearts, and badges of the task graph and the agent graph of the web board are
    floats instead of positioned elements, so WebKit scales them with the zoomed graph, too.

-   BUGFIX [code, docs]: Editor Handling of `ase alias edit`, `ase task edit`, and File Links
    `ase alias edit` runs `$VISUAL`/`$EDITOR` through the shell (supporting quoting and spaces),
    `ase task edit` prefers `$VISUAL` over `$EDITOR` like the other commands, and file links
    detect the line syntax of an auto-detected editor whose path contains spaces.

-   BUGFIX [code]: Robustness of the Task Stores and the Service
    The GitLab store no longer reports own writes as external changes, the file store reads a
    vanished task file as no task, the GitHub store lists with bounded concurrency, and the usage
    tracker, rasterizer, and board client release their subscription, WASM image, and sockets.

-   BUGFIX [code]: Popups, Timers, and Hints of the Task Boards
    The web board no longer opens a popup over a new chat popup and stops all its timers with the
    service connection, and the key hint dividers are ordered numerically.

-   BUGFIX [code]: Skill Instruction Fixes
    `ase-repo-review --auto --evidence` keeps its evidence count, `ase-task-prove` jumps to step
    3.4, `ase-meta-why` backtracks one level below the replaced cause, `ase-task-estimate`
    groups its `--calibrate` check, and `ase-meta-eli5` and `ase-sync-*` emit no duplicate output.

-   BUGFIX [code]: No Lost Change Notifications of the Local Task Store
    External task plan changes detected by the local task store are notified without its
    cross-process project lock, and a failed store subscription is retried every 5 seconds, so an
    agent of a busy fleet no longer misses changes on `Lock file is already being held`.

-   CLEANUP [code, docs]: Lint Corrections Across Tool, Plugin Skills, Meta, and Mods
    Alignment, wrapping, naming, typing, and dead-code cleanups, drifted comments and manpages
    fixed, `ase agent fleet status` says "restarted 1 time", the cache band resets its cold
    restarts on a new session, and the hook auto-approves ASE skill names with a leading `/`.

-   IMPROVEMENT [code]: Output Layout of `ase-repo-stage`
    The `ase-repo-stage` skill prefixes its lines of staged files with `▶` instead of `○` and
    separates them from its final status line by a blank line.

-   FEATURE [code, docs]: Automatic Approach Round via `--approach-auto`
    The new option `--approach-auto` of `ase-code-edit`, `ase-spec-edit`, and `ase-task-edit`
    implies `--approach` and auto-chooses the recommended answers of the approach round only,
    without implying `--grill` like `--grill-auto` does.

-   BUGFIX [code, docs]: Failed Sources of `ase util cve` Shown as Unknown
    `ase util cve` lists the sources which could not be queried in the new record field `failed`
    and shows a missing EPSS score resp. KEV entry of such a source as "unknown (source could not
    be queried)" instead of the misleading "not scored" resp. "not listed" (issue #188).

-   BUGFIX [code]: Lint Corrections of Behavior in Tool, Plugin, and Pages
    Chat bar glyphs are no longer garbled on resize, `ase task view` ignores a blank `$PAGER`, the
    service exits cleanly on a failing usage tracker stop, the boards neither open popups over a
    file confirmation nor leak terminals and retry timers, and `ase-help-skill` lists `ase-task-file`.

-   CLEANUP [code, docs]: Further Lint Corrections Across Tool, Plugin, and Pages
    Alignment, wrapping, naming, typing, and dead-code cleanups, missing trailing blank lines,
    drifted comments and manual pages (stop and pre-tool-use hooks, agent budget flags) fixed,
    and American spellings and a uniform `*MUST* *NOT*` emphasis in the skills and meta files.

-   BUGFIX [code]: Per-Task Timeout of Autonomous Agents
    The `--timeout` of `ase agent` again limits the entire processing of a task, as its follow-up
    invocations (like review, analyze, and lint) now share one deadline instead of each getting
    the full timeout anew.

-   BUGFIX [code]: Lint Corrections of Skill Instructions
    `ase-meta-sketch convert` rejects non-SVG files, `ase-task-grill` and `ase-task-implement`
    respect plans without verification, `ase-task-dissect --dry` reserves no task ids,
    `ase-code-analyze --auto` recaps all problems, and `ase-spec-activate` yields to `ase-spec-lint`.

-   BUGFIX [code]: Lint Corrections of Behavior in Tool and Plugin
    `ase_getopt` honors the option aliases of `ase:`-prefixed skills, out-of-range SVG entities no
    longer drop rasterized task attachments, the intent band keeps a held `/` or `!`, and a stale
    task band restore no longer reopens a closed or replaced band.

-   CLEANUP [code]: Lint Cleanups of Tool and Plugin
    One shared OKLab conversion and title helper definition, the file actions of `ase task board`
    in their own hook, the merging of `ase util cve` split per source, and drifted comments fixed.

2.1.8 (2026-11-29)
------------------
-   BUGFIX [code, docs]: No Orphaned Service on Preferred Port and Forced Service Stop
    A stopping service no longer clears the persisted port and token of a successor which already
    took over its preferred port, and the new option `--force` of `ase service stop|restart`
    terminates the service of the project by its process id, even if its token is unknown.


-   FEATURE [code, docs]: Clickable References in Agent Output
    The new function hooks module `ase-mods-render-refs.ts` turns URLs and references of existing
    local files (bare or `<file>:<line>`) in replies and `Bash` outputs into links, whose press in
    the fullscreen terminal runs the command of the new configuration keys `agent.open.url`,
    `agent.open.file`, resp. `agent.open.line` (default: `ase util open`).

-   FEATURE [code, docs]: File and URL Opening via CLI
    The new command `ase util open` (similar to `open-cli`) opens a file, a URL, or the payload of
    standard input with the default or a given app of the platform, through the NPM package `open`,
    with portable app names like `browser` or `firefox`, and a `<file>:<line>` at the line in
    `$VISUAL`, `$EDITOR`, Visual Studio Code, `vim`, or `vi` (the first one available).

-   FEATURE [code, docs]: Per-Turn Model and Effort Prefixes
    The new function hooks module `ase-mods-turn-adjust.ts` (derived from `use-haiku` and
    `think-hard`) runs the turn of a prompt prefixed with `__ ` on Haiku, with `$$ ` on Fable,
    resp. with `++ ` at maximum resp. with `-- ` at low effort, its subagents included.

-   FEATURE [code, docs]: Session Recap of Prompt Cache Controller
    The last ping of a SOFT auto-warm recaps the session instead of a plain keep-alive, warming the
    cache just as well, and the escalation band of the cooling resp. cold cache shows its goal, its
    open point, and its next step, switchable via the new configuration key `agent.cache.recap`.

-   FEATURE [code, docs]: Thumbnails of Pasted Images
    The new function hooks module `ase-mods-render-thumbnail.ts` (derived from `claude-image-view`)
    shows the images pasted into the prompt as a row of thumbnails in the band above the prompt,
    rasterized via `ase_rasterize`, but only on terminals with inline images. The thumbnail at the
    cursor resp. under the pointer is shown twice as large.

-   FEATURE [code, docs]: Agent Session Diagnosis
    The new skill `ase-help-diagnose` diagnoses the current or a named agent session, in general
    or for an issue hint, reporting `path:line`-cited findings with root causes and recommendations.
    The new `ase util session` command and MCP tool `ase_session` summarize the on-disk transcript
    of a Claude Code, Codex, or Copilot CLI session as metadata and a normalized event timeline.

-   IMPROVEMENT [code, docs]: Forced Terminal Images for Inline Image Rendering
    A non-empty `CLAUDE_CODE_FORCE_TERMINAL_IMAGES` now lets the terminal probe report inline image
    support (e.g. for iTerm2 3.7.3+ or Herdr), and an image not drawn by the terminal shows a setup
    hint as its alternative text.

-   IMPROVEMENT [code, docs]: Portable Browser Opening of Web Board
    `ase task board --web` opens the web board through the NPM package `open` instead of a
    hand-rolled `open`/`start`/`xdg-open` switch, gaining WSL support and a bundled `xdg-open`.

-   IMPROVEMENT [code]: Sharper Prompt Cache Tracking
    The cache controller shows an uncached request as `uncached` instead of a warm cache, takes
    the fallback TTL from the `promptCacheTtl` setting resp. the account, names the causes of the
    cold restarts (expired, model changed, prefix changed), and measures the TTL more robustly.

-   IMPROVEMENT [code, docs]: Self-Reviewed Task Plans
    `ase-task-edit` self-reviews every generated or refined plan for coverage, decisive bullet-points
    (no gaps, no transcripts), consistent names, and uncovered failure modes, and hints at
    `ase-task-dissect` for a plan of independent parts. Plans copy pinned spec values verbatim.

-   IMPROVEMENT [code, docs]: Reviewed, Deviation-Reporting, and Safe Implementation
    `ase-task-implement` reports every deviation from the plan (marked `↯`), never performs
    destructive, security-sensitive, or outside side-effecting operations unless `--unsecure`
    is given, and with `--review` fixes the effect-graded findings of a fresh reviewer once.

-   IMPROVEMENT [code, docs]: No Banner on Forked Sessions
    The `SessionStart` hook omits the ASE banner for a forked session (`--fork-session`),
    as the conversation of the parent session, including its banner, is shown again.

-   IMPROVEMENT [code, docs]: Intent Playback in Brainstorming
    `ase-meta-brainstorm` asks only unsettled, reasoned questions building on previous answers
    (possibly none), covers non-goals and anti-goals, and plays back the intent, marking stated
    vs. assumed aspects, for confirmation or correction before diverging.

-   IMPROVEMENT [code, docs]: Evidence-Only Commit Messages
    `ase-repo-commit` derives the message solely from the staged diff (narrowed to the largest
    files for big diffs), never from session recollection or with secrets, and hints at
    splitting mixed-type changes resp. at staging when the index is empty.

-   IMPROVEMENT [code]: Calm Cold Cache Escalation
    The cache escalation band shows a cold cache and the tokens rewritten by the next prompt
    in blue instead of red when the cache is below the threshold `agent.cache.threshold`.

-   IMPROVEMENT [infr]: Secret Scan Before Publishing
    The `publish` target scans the working copy with `betterleaks` (configured by
    `etc/betterleaks.toml`) for leaked secrets before bumping the version.

2.1.7 (2026-11-27)
------------------

-   FEATURE [code, docs]: Agent Guidance File Updating
    The new skill `ase-repo-agents` generates resp. updates the `About`, `Repository Layout`,
    `Build System`, and `Code Style` sections of an `AGENTS.md` from read-only verified repository
    facts, correcting only drifted facts and keeping all hand-written sections verbatim.

-   FEATURE [code, docs]: Sequential Change Set Curation
    The new option `--sequential`|`-q` of `ase-repo-dissect` walks the parts one after another
    through the Git index: staged and build-checked, optionally explained and reviewed (and
    auto-fixed), then accepted for your commit, changed, skipped, or regrouped.

-   FEATURE [code, docs]: Independent Check of Review Fixes
    With `--auto`, `ase-repo-review` lets a fresh sub-agent check every applied fix solely from
    its finding and the resulting code, and shows the outcome `VERIFIED` (with a falsifiable
    `file:line` citation), `UNRESOLVED`, `REGRESSED`, or `UNVERIFIED` per fix.

-   FEATURE [code, docs]: Falsifiable Evidence Ledger of Reviews
    The new option `--evidence`|`-e` of `ase-repo-review` backs the verdict by a per-dimension
    status `✓`/`✗`/`?`/`–`, where a `✓` requires a falsifiable `file:line` citation, and every
    `?` shows up in an `APPROVE` verdict.

-   FEATURE [code, docs]: Plain-Language Per-File Explanation of Diffs
    The new option `--explain`|`-E` of `ase-repo-diff` explains every changed file in plain
    language: its state before, its state after and why, and why it is correct, backed by
    `file:line`-cited evidence or openly marked as unverified.

-   FEATURE [code, docs]: Task Plan Implementation Proof
    The new skill `ase-task-prove` runs the witness of each `REG` and `CON` verification claim of a
    task plan, falsifies each test case or spec witness by reverting resp. mutating the change,
    and persists a proof ledger attachment with a `PROVEN` / `NOT PROVEN` verdict.

-   FEATURE [code, docs]: Sequence Number Plus Title Slug Task Ids
    The new task id scheme `flex[:<template>]` combines a reserved sequence number (`%d` or
    `%0<width>d`) with the slug of the task title (`%s`) in any order, like `flex:%d-%s`
    (the default, e.g. `50-fleet-files`) or `flex:%s-%d`. (GitHub issue #142)

-   FEATURE [code, docs]: Multiple Artifact Base Directories
    `project.artifact.<kind>.basedir` accepts a whitespace-separated list of literal directories,
    whose files are united, where the `spec` ones are passed to the upgraded SpecBook 1.6.6, and
    `ase spec init`, `ase spec export`, and `ase artifact name` use the first one.

-   FEATURE [code, docs]: Vulnerability Triage
    The new skill `ase-code-triage` checks whether the project is affected by a vulnerability, given
    by its CVE id or a description, via its published VEX status, the CVE record or Web facts, and
    the project artifacts, and emits an `AFFECTED`, `NOT-AFFECTED`, or `INCONCLUSIVE` verdict.

-   FEATURE [code, docs]: Vulnerability Lookup
    The new `ase util cve` command and MCP tool `ase_cve` gather all information on a CVE id from
    CVE.org, NVD, EPSS, CISA KEV, OSV.dev, and GitHub Advisories into one record (Markdown, YAML,
    or JSON), degrading an unreachable source to a warning.

-   FEATURE [code, docs]: VEX Status Lookup
    The new `ase util vex` command and MCP tool `ase_vex` determine the status the project published
    for itself on a CVE id in its local CSAF, CycloneDX, OpenVEX, or SPDX 3 VEX documents, as verdict
    `NOT-AFFECTED`, `AFFECTED`, `FIXED`, `UNDER-INVESTIGATION`, or `UNKNOWN`.

-   FEATURE [code]: Test Analysis Lens for `ase-code-analyze`
    The new option `--tests`|`-t` analyzes tests and the code under test as pairs for contradicting
    or unsourced expected values, insensitive tests, and missing claims or edge cases, judged
    against the specification, task plans, and standards instead of the implementation.

-   FEATURE [code, docs]: Testing Lint Aspect for `ase-code-lint`
    The new lint aspect `A22 - TESTING` flags tests which cannot fail or which fail spuriously:
    insensitive assertions, self-confirming oracles, mock echoes, nondeterminism, and leftover
    focus or unexplained skip markers.

-   IMPROVEMENT [code, docs]: Per-File Fan-Out of Thorough Reviews
    With `--thorough`, `ase-repo-review` reviews a change set of more than two files by parallel
    sub-agents, one per slice of files (at most eight), plus one for the cross-file dimensions, and
    merges their findings and evidence.

-   IMPROVEMENT [code, docs]: Stricter ChangeLog Entries
    `ase-repo-changelog` skips merge commits and non-notable changes, never invents entries or
    takes over pull request or issue references, and marks breaking changes, e.g. via
    `**BREAKING**: ` after the tags of the `RSE` format, first within their group.

-   IMPROVEMENT [code, docs]: Aligned Change Set Selection of Repository Skills
    `ase-repo-diff` gained `--staged`, `--unstaged`, `--worktree`, `--branch`, and `--commit` like
    `ase-repo-review` (renaming its short options to `-C`, `-R`, and `-B`), and `ase-repo-task`
    gained `--worktree`, all sharing the change set selection of the new `ase-common-changes.md`.

-   IMPROVEMENT [code]: Falsifiable Verification Claims
    The `CON` claims of task plans and the confirmations of `ase-task-grill` must now fix the
    observable outcome, the expected value, and its implementation-independent source, so that
    they can actually fail.

-   IMPROVEMENT [code]: Terminal Palette Colors of the Mods
    The blue and red of the cache band, code spans, picked items, and decision matrices now follow
    the palette of the terminal (ANSI colors 4 and 1) instead of fixed theme colors.

-   BUGFIX [code]: Reliable HARD Auto-Warm of the Prompt Cache
    The cache controller times the TTL from the start of a request, pings at once on a HARD
    auto-warm request, offers it only while a ping can still reach the cache, tells why a HARD
    auto-warm ended early, and keeps its escalation band hidden while a turn is running.

-   BUGFIX [infr]: Robust Website Deployment
    The GitHub Pages workflow builds and deploys in separate jobs and retries the deployment once
    after 30 seconds, as the artifact listing API often does not yet show the just uploaded artifact.

-   REFACTOR [code, docs]: Smaller Stylesheet of the Web Task Board
    `ase-task-board-web-client.styl` keeps only the base, header, lanes view, and footer styles and
    imports the agents, statistics, and graph view styles from `ase-task-board-web-client-views.styl`
    and the task dialog and popup styles from `ase-task-board-web-client-dialog.styl`.

-   REFACTOR [code, docs]: Smaller AI Usage Accounting Module
    `ase-service-otel.ts` keeps only the usage windows of the class `UsageTracker` and moves the OTLP
    decoding and ingress into `ase-service-otel-ingress.ts` and the telemetry configuration, state file,
    and project service requests into `ase-service-otel-common.ts`.

-   REFACTOR [code, docs]: Smaller Runtime Base of the Agents
    `ase-agent-runtime.ts` moves the task types and helpers of the agents into `ase-agent-runtime-task.ts`
    and their Git workspace handling into the class `AgentWorkspace` of `ase-agent-runtime-workspace.ts`.

-   REFACTOR [code, docs]: Smaller Engine of the Agents
    `ase-agent-runtime-engine.ts` keeps only the agent facades and moves the shared functionality of the
    agents of a definition into `ase-agent-runtime-defined.ts` and their phase and request agents into
    `ase-agent-runtime-delegate.ts`.

-   REFACTOR [code, docs]: Smaller Definition Model of the Agents
    `ase-agent-definition-core.ts` keeps only the definition resolution and moves the option schema
    into `ase-agent-definition-schema.ts`, the templates into `ase-agent-definition-template.ts`, and
    the kind discovery and definition loading into `ase-agent-definition-loader.ts`.

-   REFACTOR [code, docs]: Smaller Task Module
    `ase-task.ts` keeps only the task plan operations of the class `Task` and moves the `ase task` CLI
    into `ase-task-cli.ts`, the `ase_task_*` MCP tools into `ase-task-mcp.ts`, and the task store
    specification and client creation into the class `TaskStoreConnect` of `ase-task-store-connect.ts`.

-   REFACTOR [code, docs]: Smaller Model of the Terminal Task Board
    `ase-task-board-tui-model.ts` keeps only the pure types and helpers and moves the sub-hooks
    into `ase-task-board-tui-hooks.ts` and the central state hook `useBoardState` into
    `ase-task-board-tui-state.ts`.

2.1.6 (2026-11-23)
------------------

-   SECURITY [code, docs]: Bearer Token Authentication of the ASE Service
    `ase service` requires a bearer token, kept in the user-private `.ase/service.yaml`, on every request
    (`project.service.auth`, user scope only: `none`, `temporary`, or `persisted`). The web board logs in via a
    one-time nonce of `ase task board --web`, and keeps the token per tab, resp. permanently for a
    persisted token on a fixed port, verified by a port-bound challenge proof before each reuse.

-   IMPROVEMENT [code, docs]: Incompleteness in Diff Coherence Check
    `ase-repo-diff --coherence` additionally flags the gaps leaving the reconstructed thesis
    incomplete, like callers not adapted to a changed signature, as the new deviation kind
    `INCOMPLETE`, so a focused but incomplete diff is no longer judged `COHERENT`.

-   IMPROVEMENT [code]: Cheaper Sub-Agent Fan-Out of Specification Linting
    `ase-spec-lint` fans out into at most four per-file sub-agents (one per six files), and each
    sub-agent queries only the effective schema of its artifacts via `ase_specbook_query`, instead of
    reading the entire 192 KB schema configuration, so the fan-out costs only a fraction.

-   BUGFIX [code]: Mandatory Final Report in Change Review
    `ase-repo-review` parses a fenced or prose-wrapped sub-agent result, retries it once, and under
    `--auto` applies the fixes before the report, which is now always the final reply text with the
    verdict and either the findings table or the no-findings statement, so it is never unparseable.

-   BUGFIX [code, docs]: Root Documentation Files Classified as DOCS
    Artifact `files` globs prefixed with `/` resolve relative to the project root, so the default DOCS
    kind now also covers the root `{README,LICENSE,CHANGELOG}{,.md,.txt}`, and `ase-sync-reconcile`
    includes files named explicitly by its hint instead of reporting a kind conflict.

-   BUGFIX [code]: Implicit Help Option in Option Parsing
    `ase_getopt` always accepts `--help|-h`, even if missing in the passed options specification,
    so a model passing only the skill options gets the manual page instead of an unknown option error.

-   BUGFIX [code, docs]: Verification Lint After Specification Corrections
    `ase-spec-lint` lints the specification once more after applying corrections, reports newly
    introduced diagnostics in a *LINT VERIFICATION*, and under `--auto` first reverts the corrections
    causing them, so broken corrections no longer slip through to a later export.

-   BUGFIX [code]: No Branch Switch During Merge or Resolve
    `ase-repo-merge` and `ase-repo-resolve` forbid creating or switching branches mid-operation,
    overriding any "branch first" rule, as a switch destroys `MERGE_HEAD` resp. `SQUASH_MSG` and lets
    the concluding commit resp. `--continue` fail.

-   BUGFIX [code, docs]: No Whitespace Loss in Partial Staging
    `ase-repo-stage` stages entirely selected files via `git add`, and partially selected ones by line
    numbers through the new MCP tools `ase_stage_diff` and `ase_stage_select`, which derive the patch
    from Git's own diff bytes, instead of a hand-written patch losing its whitespace-only lines.

-   BUGFIX [code]: No Self-Invocation of Investigation Sub-Agents
    The investigation sub-agents `ase-code-{analyze,lint}`, `ase-docs-{proofread,refine,shorten}`,
    `ase-repo-review`, and `ase-spec-lint` disallow the `Skill` tool, so they can no longer invoke
    their same-named skills instead of performing the investigation themselves.

-   BUGFIX [code]: Fallback for Unavailable Web Search
    `ase-arch-discover` and `ase-meta-evaluate` continue from model knowledge if the `ase-meta-search`
    sub-agent gives back `ERROR:`, invoke it never via `Skill`, and a STOP of a skill invoked via `Skill`
    ends only that skill and returns to the calling skill.

-   BUGFIX [code]: No Uncommitted Squash Merges Reported as Merged
    `ase-repo-merge`, `ase-repo-stage`, and `ase-task-implement` judge their Git checks by the output of
    shell-neutral commands, no longer by an invisible exit status, and `ase-repo-merge` reports a squash
    merge as merged only if a squash commit landed or no squashed changes are left uncommitted.

-   BUGFIX [code]: No Dropped Templates Before Tool Calls
    A template requested before a tool call is emitted as reply text before that call, never only in
    a thinking block, and only filler text is forbidden, so models no longer stay silent until the last
    tool call and drop the sections of `ase-code-insight`.

-   BUGFIX [code, docs]: No Unrelated Findings in Changeset Linting
    Under `--staged`/`--unstaged`, `ase-code-lint` and `ase-spec-lint` keep a problem only if its new
    `evidence` lines overlap the changeset, no longer if its correction touches adjacent lines, and
    count the problems outside the changeset in the summary.

-   BUGFIX [code]: Downloadable Binary Attachments in the Web Task Board
    The sandboxed plan frame of the task dialog grants `allow-downloads`, so the download link of
    a binary attachment saves the file in Chromium and Firefox, too.

-   BUGFIX [code, docs]: Immediate Recovery of Crashed Agents Restarted by the Fleet
    A run whose recorded process is provably dead is recovered right away, independent of its
    still fresh run lock, by seizing it through an own seize lock. The container image adds `procps`.

-   BUGFIX [code, docs]: No Denied File Edits Containing the `⧉ ASE` Prefix
    The `pre-tool-use` hook denies only shell commands printing skill output, but no longer commands
    writing the prefix into files (redirections, `tee`, in-place edits, interpreter file writes).

-   UPDATE [infr]: No High Advisories in Transitive NPM Dependencies
    Upgrades `json-asty`, `@rse/mrcs`, and `@rse/specbook`, and pins fixed versions of `axios`,
    `fast-xml-parser`, and `underscore` via overrides.

-   REFACTOR [code]: Shared Separator Styling of the Web Task Board
    The separators and key hint actions of the web board are styled through one global rule
    instead of five copies.

-   REFACTOR [code]: Shorter Start Flow of the ASE Service
    `ase service start` splits off the serve flow of the detached service, the start lock, and the
    termination of a failed child process into their own methods.

2.1.5 (2026-11-21)
------------------

-   FEATURE [code, docs]: ChangeLog Formats via `ase-format-changelog.md`
    New meta file defining the own format `RSE`, *Keep a Changelog* `KAC`, and *Conventional Changelog*
    `CCL`. `ase-repo-changelog` detects the format or takes it from `--format|-F`, and the entries of
    `ase-{code,spec}-edit`, `ase-repo-dissect`, and task plans follow it, too.

-   IMPROVEMENT [code]: Plain `⧉ ASE` Prefixes Instead of Bullet Tags
    The skills prefix their output lines with a plain `⧉ **ASE**:` instead of the often unexpanded
    `<ase-tpl-bullet-{normal,secondary,signal}/>` template tags, which are dropped entirely.

-   IMPROVEMENT [code]: No Repeated Step Outputs at Turn End
    The `stop` hook lists the lines with unfilled template placeholders and asks to repeat only them,
    and the focus mode rule of the skills applies only if the harness states this mode explicitly.

-   IMPROVEMENT [code]: Bounded Word Diff in the Task Band
    `ase-mods-task-edit` skips the word emphasis of the last-change diff if more than 1,000,000
    word pairs would have to be compared, so very large task changes no longer stall the band.

-   IMPROVEMENT [code, docs]: New ChangeLog Section after Release in `ase-repo-changelog`
    The skill detects upfront a most recent section already released via a Git tag `N.M.K` resp.
    `vN.M.K`, leaves it untouched, and inserts a new section for the next patch version instead.

-   IMPROVEMENT [code, docs]: Options `--staged` and `--unstaged` for `ase-repo-changelog`
    The skill creates entries just for the staged resp. unstaged and untracked changes (with both,
    for all uncommitted ones), skipping the scan of the Git commits since the last released tag.

-   IMPROVEMENT [code, docs]: Option `--file` for `ase-repo-changelog`
    The skill operates on an explicitly given ChangeLog file instead of the nearest `CHANGELOG.md`
    up the directory tree, e.g. on the `CHANGELOG.md` of a sub-project in a monorepo.

-   IMPROVEMENT [code, docs]: Option `--auto` for `ase-code-analyze`
    The skill fixes all reported problems automatically by minimal root-cause corrections, honoring
    the RESOLVING tenets, skips problems demanding a human decision, and drops fixed `ase-issue-*`.

-   IMPROVEMENT [code, docs]: ChangeLog Entries of `ase-code-lint --auto` and Option `--no-changelog`
    `ase-code-lint --auto` adds a `CHANGELOG.md` entry per applied correction like `ase-code-analyze
    --auto`, both suppressible via `--no-changelog|-C`, which the `implementer` agent uses for linting.

-   IMPROVEMENT [code, docs]: Analyzing in the `implementer` Agent and `ase-code-analyze --worktree`
    With `--params analyze=true`, the agent runs `ase-code-analyze --auto -S MEDIUM` on its change set
    between review and lint, inside its ASE worktree via the new `--worktree|-w` option of the skill.

-   BUGFIX [code, docs]: No Always-Partial Change Set Snapshots of Request Agents
    Request agents with `--attach-changeset` derive the partial state from a failed processing only,
    as they have no phase state, so `--workdir target` stores and `changeset` labels them correctly.

-   BUGFIX [code, docs]: No Duplicate Services on Concurrent `ase service start`
    Concurrent starts serialize through the lock `.ase/service.start.lock` and re-probe under it,
    so parallel callers no longer spawn orphaned services which overwrite the usage windows.

-   BUGFIX [code]: No Stale Inherited Values after Scope Switches in `ase config edit`
    The modal refreshes a shown inherited value once the scopes are re-read, so RETURN after a scope
    switch no longer writes the old value over the just typed one onto the stronger scope.

-   BUGFIX [code]: No Reset of the Active Task on Compaction or Resume
    The `session-start` hook keeps the task id set earlier in the session on a `compact` or `resume`
    source, instead of resetting it to `$ASE_TASK_ID` resp. `default`.

-   BUGFIX [code]: No Transfers into Unreachable States in the TUI Task Board
    RETURN in the transfer popup ignores a state no longer reachable after a concurrent status change,
    like a mouse click does, so it can no longer bypass the lifecycle model.

-   BUGFIX [code]: No Lost Labels in the Gitea and GitHub Task Store Plugins
    Gitea saves resolve the label ids from a fresh listing instead of a never-expiring cache, and
    GitHub judges recently written issues by themselves before deleting a seemingly unused label.

-   IMPROVEMENT [docs]: Option Alias Example `--well-done`
    The manual pages of `ase alias` and `ase-meta-alias` show an option alias `--well-done` of
    `ase-code-edit`, expanding to `--ground --approach --grill --grill-rounds=3`.

-   BUGFIX [code]: Various Skill Corrections
    `ase-repo-dissect` diffs against `HEAD`, `ase-sync-reconcile` loads `TASK` via the task tools,
    `ase-task-implement` and `ase-task-dissect` keep their merge base resp. part ids, and
    `ase-repo-review`, `ase-meta-config`, and `ase-repo-changelog` fix guards and fallbacks.

-   BUGFIX [code]: Skill Lint Corrections
    Fix lost decision reports on `STOP` in `ase-{code,spec}-edit`, tie handling in `ase-meta-evaluate`,
    `--dry` ids in `ase-task-dissect`, pinned `git diff` formats in `ase-repo-{dissect,stage}`, the
    `SPECIFYING TENETS` of `ase-sync-{import,reconcile}`, and option validation in `ase-arch-discover`.

-   BUGFIX [code]: Skill Error Reporting and Hardening
    `ase-{arch,code}-analyze` validate `--prefix` and report no problems, `ase-docs-{proofread,refine}`
    reject empty documents, `ase-task-{edit,integrate}` and `ase-sync-export` report failed loads,
    saves, resp. calls, `ase-repo-{review,task}` validate `--branch`/`--commit`, and `ase-repo-{dissect,
    stage}` use the Git directory instead of `/tmp`.

-   BUGFIX [code]: Diff and Conflict Resolution Corrections
    `ase-common-diff.md` computes the start of insertion-only hunks and extends non-unique contexts
    for `Edit`, and `ase-common-resolve.md` keeps a `.current` backup and removes only its own backups.

-   BUGFIX [code]: Rasterize Worker Error Reporting
    The `ase_rasterize` worker now also reports errors thrown while posting a successful result.

-   BUGFIX [code]: No Stale Service After `ase setup update`
    `ase setup update` stops the ASE service again at its end, so a service re-spawned with the old
    code by the MCP bridge of a still running agent tool session during the update does not survive.

-   BUGFIX [code]: Config Lock, SpecBook Query, and Task Store Rescan Races
    `Config.lock` creates a missing file in append mode, so it no longer truncates a concurrent write,
    `ase_specbook_query` runs in the SpecBook worker thread like lint and export, and the `ase` task
    store plugin no longer reports its own writes during a rescan as external changes.

-   BUGFIX [code]: No Lost Change Detections in the GitHub Task Store Plugin
    The `github` task store plugin advances its polling state only after all changed issues were
    collected, so a poll failing midway (e.g. on a network error) no longer silently drops the
    detected changes, but lets the next poll report them.

-   BUGFIX [code]: No Second Service After a Lost Port Race
    `ase service start` treats a spawned service, which cleanly exits after losing the port race to a
    concurrently started service of the same project, as a successful start, so it no longer clears
    the persisted port of the winner and spawns a second service.

-   BUGFIX [code]: Follow-Up Options of `ase agent <kind> restart`
    The `--followup-*` options collect their values into the command actually parsing them, so
    `ase agent <kind> restart` no longer silently drops them and restarts the agent without them.

-   BUGFIX [code]: No Hidden Label Rejections in the GitHub Task Store Plugin
    The `github` task store plugin tolerates a failed label creation only for an already existing
    label, so a rejected one (like an `ase:<key>:<value>` label over 50 characters) is reported
    with its reason before any relation or comment of the issue is modified.

-   BUGFIX [code]: Explicit Epics in the GitHub, GitLab, and Gitea Task Store Plugins
    A task whose `Group` equals its own `Id` can be saved again: the `github` plugin carries it by
    an `ase:Group:<id>` label instead of making the issue its own sub-issue, and all three plugins
    no longer reject a new explicit epic for referencing a not yet existing issue.

-   BUGFIX [code, docs]: No Overwrite of Concurrent Issue Changes via Stale Cached Loads
    The `github`, `gitlab`, and `gitea` task store plugins drop the cached load of an issue when
    determining its revision, so a conditional save or a part endpoint retry no longer pairs the
    fresh revision with a stale plan and silently overwrites a concurrent external change.

-   BUGFIX [code]: No Lost Changes on Failed Polls in the GitLab Task Store Plugin
    The `gitlab` task store plugin advances its change detection state only after all changed issues
    of a poll were loaded, so a failed load (like of the issue links) no longer silently swallows the
    detected changes, but lets the next poll report them again.

-   BUGFIX [code]: No Lost Changes on Failed Polls in the Gitea Task Store Plugin
    The `gitea` task store plugin advances its change detection state only after all changed issues
    of a poll were loaded, so a failed load (like of the blocking issues) no longer silently swallows
    the detected changes, and a newer own write of an issue is no longer overwritten by the poll.

-   BUGFIX [code]: No Reopened Issues on Lifecycle Model Switches
    Switching the lifecycle model of a project on the `github`, `gitlab`, or `gitea` task store
    saves the mapped task states only under the new model, so finished tasks no longer get their
    issues reopened and read back in the initial state (a failed save switches back for a repeat).

-   BUGFIX [code]: No-Op Config Deletes Below Missing Maps
    `ase config delete`, `ase_config_delete`, and emptying a never-set value in `ase config edit`
    no longer fail with `Expected YAML collection at <seg>` when a parent map of the key is missing.

-   BUGFIX [code]: No Lost Phase Claims on Request-Mode Agent Recovery
    The recovery of a request-mode agent (like `researcher` or `estimator`) keeps the terminated
    runs still recording claims of the phase mode, so its recovery still releases their tasks
    instead of leaving them in the activity state with the `:active` tag forever.

-   BUGFIX [code]: Idle Timeout of `ase service` Despite Aborted Requests
    The service releases its in-flight accounting of a request also when the client aborts it (like
    the 2s probe timeout, a cancelled board fetch, or an MCP disconnect during payload parsing), so
    it no longer stays busy forever and stops again after its idle timeout.

-   BUGFIX [code]: Major Version Updates of the CLI via `ase setup update`
    The CLI is updated via `npm install -g @rse/ase@<latest>` instead of `npm update -g`, which never
    crosses a major version, so the CLI no longer silently stays behind the updated plugin.

-   BUGFIX [code]: No Unassigning by Confirming the Assign Popup in the Web Task Board
    The assign popup prefills the assignee of tasks not on the filtered board (graph context nodes,
    tasks opened via dependency links) from the service, so RETURN no longer unassigns them.

-   BUGFIX [infr]: Re-Runnable Website Deployment
    The GitHub Pages workflow names its artifact per run attempt, so a re-run no longer fails with
    `Multiple artifacts named "github-pages" were unexpectedly found for this workflow run`.

-   UPDATE [infr]: Upgraded GitHub Actions
    The GitHub Pages workflow uses `actions/checkout@v7` and `actions/setup-node@v7`,
    and builds the website with the Node.js 26 LTS instead of 24.

-   BUGFIX [docs]: Website Corrections
    `Section-Usage` lists all skill groups of a label and `Modal-Help` restores the target of a
    cross-link scrolled to within an active search.

-   CLEANUP [code]: Skill and Meta Wording Cleanups
    Streamline `ase-meta-{evaluate,quorum,proximity}`, `ase-task-{edit,estimate}`, `ase-help-intent`,
    and the meta files `ase-{control,dialog,getopt,skill,format-task}.md`, and let `ase-meta-evaluate`
    and `ase-meta-quotes` run `ase-meta-search` in (parallel) sub-agents.

-   REFACTOR [code]: Shared Diff Normalization and Application
    The identical change normalization and the dialog-and-apply steps of `ase-docs-{proofread,refine,
    shorten}` move into the new `diff-normalize` and `diff-apply` definitions of `ase-common-diff.md`,
    and `ase-task-grill` reuses `task-next-handoff` for its hand-offs.

-   REFACTOR [code]: Extracted Tool and Mod Helpers
    Extract `resolveTag` of `ase-agent-definition-core`, `renderHeader` and `keyHints` of `ase-man-tui`,
    the shared `configure` of the GitHub, GitLab, and Gitea task store plugins, and `card` of the
    grilling mod `ase-mods-task-grill`.

-   REFACTOR [code]: Split Task Board Key and Stats Functions
    `handleKey` of `ase-task-board-tui-control` delegates to `handleTaskKey` and `handleViewKey`,
    and `renderStats` of `ase-task-board-tui-view` extracts its usage bars into `statsUsage`.

2.1.4 (2026-11-21)
------------------

-   FEATURE [code]: Interactive `AUTO GRILLING` Answer
    The grilling dialog of `ase-task-grill`, `ase-code-edit -g`, and `ase-spec-edit -g` offers a new
    fixed answer `AUTO GRILLING`, which auto-chooses the recommended answers of the current and all
    remaining rounds like `--auto` resp. `--grill-auto`, without forwarding it to later grillings.

-   FEATURE [code]: Grounding Option for More Skills
    Add a `--ground`/`-G` option to `ase-meta-{why,evaluate,diaboli,steelman,brainstorm}` and
    `ase-task-reboot`, grounding them once in the project artifacts and the Internet/Web, with causes
    resp. arguments tagged by evidence or as unverified, and let the `rebooter` agent pass it.

-   FEATURE [code]: Follow-Up Prompts for Agents
    Agent definitions declare follow-up prompts (`followup` resp. `--followup-*`), invoked after a
    successful prompt in a fresh or resumed agent tool session and only if their conditions hold,
    which the `implementer` agent uses to lint its change set with `--params lint=true`.

-   FEATURE [code]: Automatic Fixing and Worktree Option for `ase-repo-review`
    Add an `--auto`/`-a` option to `ase-repo-review`, fixing the rendered findings in the reviewed
    files on disk, and a `--worktree`/`-w` option, reviewing the uncommitted changes of an ASE worktree.

-   FEATURE [code]: Review Option for the `implementer` Agent
    With `--params review=true`, the `implementer` agent reviews its uncommitted change set via the
    follow-up prompt `ase-repo-review --auto`, fixing the findings before the commit (and the linting).

-   IMPROVEMENT [code]: Hunk-Only Checks in `ase-{code,spec}-lint` and `ase-code-analyze`
    Under `--staged` and `--unstaged`, `ase-code-lint`, `ase-spec-lint`, and `ase-code-analyze` now
    report (and correct) only the problems within the changed hunks of the Git changeset (from `git
    diff -U0`), instead of all problems of the touched files, where untracked files count entirely.

-   IMPROVEMENT [code]: Worktree Option for `ase-code-lint`
    Add a `--worktree`/`-w` option to `ase-code-lint`, linting inside an existing ASE worktree, so
    `--staged` and `--unstaged` refer to its Git changes and relative source references resolve there.

-   IMPROVEMENT [code]: No Attachments in `ase-task-edit` Rendering
    The plan printed by `ase-task-edit` now omits the attachment blocks of its backmatter, as they
    are irrelevant to refining the plan and are shown by `ase-task-view` instead.

-   IMPROVEMENT [code]: Rename Task Board View `statistics` to `task-stats`
    The statistics view of the terminal and web task boards is now labeled `task-stats`, in line
    with the other views `task-lanes`, `task-graph`, `agent-logs`, and `agent-graph`.

-   IMPROVEMENT [docs]: npm Statistics on the Website
    The `Project` pull-down menu of the website header provides a new entry `Statistics`,
    linking to the npm download statistics of `@rse/ase` on npmchart.com.

-   BUGFIX [code]: Web Search Through Any Search Tool
    The `ase:ase-meta-search` sub-agent no longer has a fixed tool allowlist, but uses any available
    Web search tool (e.g. of an LLM gateway), and `ase-meta-search` and `ase-task-research` provide
    the corresponding new `--services` backend `other`

-   BUGFIX [code]: All Sections in `ase-code-insight` Output
    `ase-code-insight` now gathers abstract, authors, and churn first and then displays all three
    sections together, so a model batching their commands no longer drops them from the output.

-   BUGFIX [code]: Result Table for `--auto` Corrections
    `ase-{code,spec}-lint` and `ase-docs-{proofread,refine,shorten}` now close an `--auto` run with a
    result table listing every problem with its outcome (`APPLIED`, `SKIPPED`, or `FAILED`), so the
    applied changes stay visible also when only the final reply text is shown (e.g. headless).

-   BUGFIX [code]: Accurate Hint on Unstaged `CHANGELOG.md` in `ase-repo-commit`
    `ase-repo-commit` now hints to stage a `CHANGELOG.md` with only unstaged changes instead of
    asking to run `ase-repo-changelog` again, and `ase-repo-changelog` hints that its update is
    still unstaged, which it deliberately keeps, as the file may carry further unrelated changes.

-   BUGFIX [code]: Visible Parts Report in `ase-{repo,task}-dissect`
    The `DISSECTION` parts report is now explicitly emitted as plain reply text before the next
    step's tool calls, never through a tool call like a `printf` via `Bash`, so it stays visible.

-   BUGFIX [code]: No Spacer Text Between Tool Calls
    The skill output conventions now forbid filler or spacer text (like a literal `<br>`) before or
    between tool calls, which a model emitted as a substitute for silence, e.g. in `ase-arch-discover`.

-   BUGFIX [code]: Robust npm Download Counts in `ase_component_info`
    The npm downloads are now fetched through bulk requests of up to 128 unscoped packages (scoped
    ones individually), retried once on HTTP 429, HTTP 5xx, or a network error, with every failure
    logged at debug level, instead of one silent request per package turning any failure into `N.A.`.

-   BUGFIX [code]: Paint Grilling Detail Cards over the Legend
    The hover cards of the grilling table are now drawn after the text following the table, so a
    card extending below the table paints over the legend instead of being overlapped by it.

-   BUGFIX [code]: No Digit Hotkeys for HARD Auto-Warm Buttons
    The HARD auto-warm buttons of the cache band no longer carry the digit hotkeys `0`-`5`, as a
    digit typed into the empty prompt (e.g. a grilling answer) accidentally pressed them.

-   UPDATE [infr]: Upgraded NPM Dependencies
    Upgraded the dependencies of `pages/`, `plugin/`, and `tool/`, among them `@lucide/astro`,
    `@videojs/html`, `vue`, `undici`, `@gitbeaker/rest`, and `markdownlint-cli2`.

2.1.3 (2026-11-20)
------------------

-   IMPROVEMENT [code]: Report Current Entity Tag on Refused `ase_task_save`
    A plain `ase_task_save` of an existing task (without `base`, `force`, or `create`) now reports
    the current entity tag of the stored plan in its refusal, so a single follow-up save with it as
    `base` succeeds, as weaker models looped through re-loads and re-saves instead.

-   IMPROVEMENT [code]: Silent Probes and Call First in `ase-meta-compat`
    `ase-meta-compat` now computes all probes silently without a running `<actuals>` map, lists
    them as compact `<id>: <instruction>` pairs, and makes the `ase_compat` call its first visible
    action, as weaker models echoed the placeholder state as reply and ended the turn early.

-   IMPROVEMENT [code]: Bind Status Lines of Skills to Tool Evidence
    Plan-saving status lines now carry the short entity tag (`⌗ tag:`), and `changes applied` of
    `ase-code-edit` and `ase-spec-edit` the count of the edited files (`✎ files:`) resp. `no changes`,
    plus rules against status lines and narrated tool calls without real tool calls, as weaker
    models printed successful runs without any tool call.

-   IMPROVEMENT [code]: Serve Skill Manual Pages via `ase_getopt` for `--help`
    `ase_getopt` now returns the `help.md` of the skill as `help` on `-h`/`--help`, which the skill
    outputs verbatim, as weaker models skipped the `Read` of the file and fabricated, paraphrased,
    or pseudo-called the manual page instead.

-   IMPROVEMENT [code]: Quote Placeholder Names in Code Spans
    `ase-skill.md` now requires quoted markup, code, and placeholder names in authored text to be
    enclosed in backtick code spans, so the `Stop` hook no longer mistakes them for unfilled placeholders.

-   IMPROVEMENT [code]: Load Core ASE MCP Tools Upfront
    The MCP tools `ase_getopt`, `ase_task_{id,load,save}`, `ase_timestamp`, and `ase_artifact_list`
    are now marked `anthropic/alwaysLoad`, so Claude Code no longer defers them behind `ToolSearch`,
    whose schema-less results broke non-Anthropic models behind gateways.

-   IMPROVEMENT [code]: Report Missing Task in `ase_task_load`
    The MCP tool `ase_task_load` now returns a `WARNING:` line instead of an empty text for a
    not yet existing task, as weaker models read an empty result as a tool failure.

-   IMPROVEMENT [code]: Re-Prompt on Leaked Template Placeholders
    The `Stop` hook of Claude Code now re-prompts the model once per turn, if its reply text still carries
    unfilled template placeholders like `<ase-task-id/>`, and `ase-skill.md` forbids them explicitly.

-   IMPROVEMENT [code]: Never Produce Skill Output Through a Tool Call
    `ase-skill.md` and `ase-dialog.md` now require skill output as plain reply text, and the `PreToolUse`
    hook denies shell commands printing ASE templates, as tool results are not shown.

-   IMPROVEMENT [code]: Block Skill Self-Invocation
    The `PreToolUse` hook of Claude Code now denies a `Skill` call re-invoking the ASE skill already
    loaded in the current turn with identical arguments and no file/task changes since, as it reloads the workflow.

-   IMPROVEMENT [code]: Forbid Project File Changes in Planning Skills
    `ase-common-task.md` now provides a plan-only rule, expanded by `ase-task-{edit,grill,condense,reboot}`,
    which forbids any project file change, as weaker models implemented plain plan requests.

-   IMPROVEMENT [code]: Skip Function Hooks Tools When Absent
    The skills no longer search via `ToolSearch` for the tools of the function hooks module (`ase_mods_*`,
    `ase_task_band`) in headless sessions or when not listed among the tools, as such searches were futile.

-   IMPROVEMENT [code]: Forbid Reading the Skill Definition From Disk
    `ase-skill.md` now states that a skill invocation of Claude Code already provides the complete
    skill instructions, as some models re-read the `SKILL.md` file of an invoked skill in chunks.

-   IMPROVEMENT [code]: Never Wait on Sub-Agents Through Tools
    `ase-control.md` now requires silent waiting by ending the turn for *all* backgrounded sub-agents,
    and forbids waiting tools like `Monitor`, as a backgrounded review agent caused a bogus call.

-   IMPROVEMENT [code]: Never Retry Failed Option Parsing
    `ase-getopt.md` now requires passing the user arguments unchanged in exactly one `ase_getopt` call,
    and reporting an `ERROR:` result as final, as weaker models retried without the offending option.

-   IMPROVEMENT [code]: Split Off Task Id Prefix in Option Parsing
    `ase_getopt` now optionally splits off a leading `<id>:` (or sole `<id>`) into `task`,
    consumed by `ase-task-{edit,status,assign,research,dissect}`, `ase-repo-task`, and the
    `task-react-id` macro of `ase-task-{grill,condense,reboot,implement,integrate}`,
    as weaker models ignored the prefix, and `ase alias expand` shows the split off task id.

-   BUGFIX [code]: Check Option Alias Deletions in `ase alias delete` and `ase alias edit`
    `ase alias delete --option|--default` now checks the remaining tuning of the skill, and
    `ase alias edit` checks all tuned skills of both scopes, as a still referenced option alias
    was deletable, breaking every `ase_getopt` and `ase alias expand` of the skill.

-   BUGFIX [code]: Refuse Finished Plans Upfront in `ase-task-reboot`
    `ase-task-reboot` now stops early on a plan in a finished lifecycle state, as its `Status:`
    reset to the default state is unreachable from there and the save failed with a raw task store
    error only after the entire grounding and re-creation work.

-   BUGFIX [code]: Never Clean Up the Origin Working Copy in `ase-task-integrate`
    `ase-task-integrate` now requests no `--cleanup` for a change set in the origin working copy, as
    on another target branch `ase-repo-merge` removed the session's own working copy and its branch,
    or warned spuriously on the main working copy.

-   BUGFIX [code]: Refuse Unready Plans in `ase-task-integrate` and `ase-task-implement`
    Both skills now pre-check the `Status:` of `enterprise` (and, for implementing, `team`) plans and
    stop early, as their "reachable" guard held for almost every state, so e.g. `DRAFTED` plans were
    integrated and `INTEGRATED` or `CANCELLED` ones merged again with an untouched `Status:`.

-   BUGFIX [code]: Record Skipped Grilling Questions as Open in `ase-task-grill`
    `SKIP GRILLING` now leaves all questions of the round unanswered and records them as `[?]`,
    as the merge step accepted all `★` recommendations, so the questions were never re-asked.

-   BUGFIX [code]: Reserve Recommendation and Decision Markers in Grilling
    The grilling rounds now use `★` and `⚑` only as the markers of at most one answer per question,
    as a grilled subject about them showed the glyphs in other answers, misread as recommendations.

-   BUGFIX [code]: Detect Dissection Collisions Under Every Task Id Scheme
    `ase-task-dissect` now also detects existing parts by their title within the epic, as the
    proposal ids matched real ids under scheme `any` only and re-runs silently duplicated parts.

-   BUGFIX [code]: Tag Only Clear Sections on Early Stop in `ase-task-grill`
    `ase-task-grill` now tags only the sections without any open point on an early stop, as it
    otherwise tagged `DESIGN` and `VERIFICATION` under `--until MUST` without asking their
    questions, so every later run skipped them, even with `--until SHOULD`.

-   BUGFIX [code]: Stop on Every Failed Task Saving in `ase-repo-task`
    `ase-repo-task` now stops with an error on every failure of `ase_task_save`, not only on an
    existing task, as it otherwise switched to a non-persisted task id and reported "task derived".

-   BUGFIX [code]: Parse Spec Options Named `--no-<x>` as Regular Options
    The MCP tool `ase_getopt` now returns a spec option like `--no-cleanup` under key `noCleanup` and
    as `true` when given, as commander treated it as a negation which was `false` also when given.

-   BUGFIX [code]: Disambiguate Edit Commands in Analyzer Hints
    The final hints of `ase-code-analyze` and `ase-arch-analyze` now lead the near-identical
    `/ase-task-edit` and `/ase-code-edit` commands with distinct wording, as the model confused them.

-   BUGFIX [code]: Realize Draft-Only Bullet-Points When Ignoring a Draft
    `ase-task-implement` now resets the `[x]` and `[/]` checkboxes when a non-draft run ignores an
    undelivered implementation draft, as it otherwise skipped the points realized in the draft only.

-   BUGFIX [code]: SOFT Auto-Warm Across Compactions
    The cache controller of the function hooks no longer stops a SOFT auto-warm, when the first ping
    after a compaction (e.g. the idle compaction of Claude Code) writes the cache of the compacted
    conversation, and takes over its new size for the escalation and the auto-warm threshold.

2.1.2 (2026-11-19)
------------------

-   FEATURE [code]: Scala, Rust, Go, and C#/.NET Support for "ase-arch-discover"
    The skill `ase-arch-discover` now detects Scala, Rust, Go, and C#/F# projects, discovers their
    packages via Web search plus Scaladex, crates.io, pkg.go.dev, resp. NuGet search, and the MCP
    tool `ase_component_info` fetches their metadata from Maven Central, crates.io and its sparse
    index, the Go module proxy, deps.dev, and pkg.go.dev, resp. the NuGet APIs.

-   FEATURE [code]: Python Support for "ase-arch-discover"
    The skill `ase-arch-discover` now detects Python projects of the packaging tools `pip` and `uv`,
    discovers PyPI packages via Web and GitHub search, and the MCP tool `ase_component_info`
    fetches their metadata from the PyPI JSON API and their downloads from `pypistats.org`.

-   IMPROVEMENT [code]: Own Decisions Report of Artifact-Changing Skills
    The skills `ase-task-implement`, `ase-code-edit`, and `ase-spec-edit` now close with a
    `WHAT`/`WHY` table of the decisions taken on their own (neither in query/plan nor during
    grilling), limited to the focus areas `DOM`, `IFC`, and `ARC`, ranked by them and numbered
    `D01`, `D02`, etc., via the new shared meta file `ase-common-decision.md`.

-   IMPROVEMENT [code, docs, infr]: Convenience "--statusline" Option of "ase setup install"
    The command `ase setup install` now accepts `--statusline`, which additionally activates the
    ASE statusline after the installation, like a subsequent `ase setup statusline activate`.

-   IMPROVEMENT [code, docs, infr]: Convenience "restart" Commands
    All CLI command groups with `start` and `stop` (`ase service`, `ase task store`,
    `ase agent <kind>`, `ase agent relay`, and `ase agent fleet`) now also provide `restart`,
    which stops and then starts again, taking the same options as `start`.

-   IMPROVEMENT [code]: Agent Budget "none" or 0 as No Cost Cap
    The option `-B|--budget` (and `budget` of the fleet configuration) of all agents now accepts
    `none` or a zero amount, which passes no cost cap to the agent tool, instead of rejecting it
    as a non-positive number (see issue #130).

-   IMPROVEMENT [code]: Portable URL Fetching in "ase-arch-discover"
    The skill `ase-arch-discover` now fetches the Maven Central and GitHub search URLs with the
    built-in web fetch tool of the agent tool instead of the less portable `curl` command.

-   IMPROVEMENT [docs]: Website Credits and Wording
    Added two contributors to the thanks section of the website and changed the adjective
    "opinionated" to "extensive" in the project description of `README.md` and the website title.

-   BUGFIX [code]: Non-Blocking MCP Handshake of "ase mcp"
    The MCP bridge `ase mcp` now answers the MCP handshake and tool listing in-process and starts
    the service in the background, so a slow service start no longer exceeds the connect timeout.
    Tool calls fail at once if the service cannot start (else after 120 seconds), and the tools
    are re-announced once connected, so a running service of another version is re-listed.

-   BUGFIX [code]: More Robust Skill Interpretation by Weaker Models
    The `--help` option of all skills now reads and outputs `help.md` explicitly instead of relying
    on a nested `@` include, which is not expanded inside meta files. Setting placeholders (also in
    `ase-meta-compat`) is now explicitly silent internal state, and option parsing via `ase_getopt`
    is now explicitly mandatory whenever options are given.

-   BUGFIX [code]: Latest Maven Version in "ase-arch-discover"
    The MCP tool `ase_component_info` now takes the most recently released stable version of a
    Maven package instead of the highest version number of Maven Central, which can be an old
    pre-release (like a milestone), so actively maintained packages are no longer ranked as stale.

-   BUGFIX [code, infr]: Blind Grading of "ase-meta-compat" Probes
    The MCP tool `ase_compat` now grades all submitted actual probe results as pass/fail, never
    revealing the expected values, and rejects an incomplete submission, so an eager early call of
    the skill can no longer contaminate the blind self-test (see issue #128).

-   BUGFIX [code]: Finish Tasks Already Claimed by an Agent
    The skills `ase-task-implement` and `ase-task-integrate` now also set the final `Status:` of a
    task already put into `IMPLEMENTING` resp. `INTEGRATING` by its claiming agent, so the
    `implementer` agent no longer stalls successfully implemented tasks (see PR #125).

-   UPDATE [infr]: Upgraded NPM Dependencies
    Upgraded the dependencies of `pages/`, `plugin/`, and `tool/`, among them `markdownlint`,
    `@eslint/markdown`, and `eslint-markdown` of the plugin lint toolchain.

2.1.1 (2026-11-16)
------------------

-   FEATURE [code]: Agent Budget Option "-B|--budget"
    The new option `-B|--budget <usd>` of all agents (default: `20`) limits the costs of processing
    a task via the native soft cost cap of the agent tool (`--max-budget-usd` of `claude` resp.
    `--max-ai-credits` of `copilot`), where an exhausted budget fails the processing.

-   BUGFIX [code]: Service Shutdown and Session Id Hardening
    `stopService` of `ase-service` now guards itself against a repeated shutdown (`/stop`, signal,
    or idle tick), and `sessionState` of `ase-config-core` rejects the path-traversing session ids
    `.` and `..`.

-   CLEANUP [code, docs, infr]: Documentation Reconciled with Implementation
    `README.md`, `AGENTS.md`, 21 manual pages of `tool/man/`, and 24 skill `help.md`
    files corrected against `tool/src/` resp. `SKILL.md`: wrong defaults, examples, and behaviors,
    and missing options, configuration keys, and edge cases (e.g. `ase-meta-config` key list).
    The nested list items of `AGENTS.md` are now separated by blank lines for readability.

-   CLEANUP [code]: Skill Lint Corrections and Shared Diff Hunk Rendering
    About 25 lint findings fixed across the skills: stale or wrong help pages, flow and logic slips
    (`ase-repo-import`, `ase-repo-stage`, `ase-docs-shorten`, `ase-task-view`), and a branch name
    check in `ase-repo-merge`. The diff hunk rendering of the `ase-docs-*` skills moved into the
    new `ase-common-diff.md`, and the hand-offs of `ase-task-grill` reuse `task-next-handoff`.

-   CLEANUP [code]: Mods Robustness Fixes
    The prompt cache label of `ase-mods-cache` no longer shows `warm` within the margin and drops
    pings overtaken by a new turn, `ase-mods-render-image` sanitizes non-finite sizes, and
    `ase-mods-task-edit` tolerates a failed task load and a `---` line without `Type:`.

-   CLEANUP [docs]: Website Cache Options and Comment Cleanups
    The configuration table of the website lists the new `agent.cache.*` keys, and the terminal
    widget, progress feature, and title section got clarified comments and formatting.

-   REFACTOR [code]: Tool Lint Cleanups
    Long functions split (`resolveModel`, `probeConfig`, `infoBox`, `renderField`), the task rename
    loads only the referring plans, `onTaskKey` of the web board dispatches via `dialogKeys`, and
    the comments of `ase-lib-table` and `TaskStoreClient` were corrected resp. completed.

2.1.0 (2026-11-16)
------------------

-   IMPROVEMENT [pages, docs]: ASE 2.1 News Highlights
    The ASE 2.1 section of `NEWS.md` got `####` highlight sub-sections (text, commands, and
    screenshots) for the grilling and the configuration editor, rendered on the News page as
    USP rows, like the ASE 2.0 section.

-   FEATURE [code, plugin, docs]: Merged Concurrent Task Plan Changes
    A conditional task plan save hit by a concurrent change now merges both changes part-wise
    (header keys, `##` body sections, attachments) and fails only on overlapping parts, while
    `ase_task_save` without `base` no longer overwrites an existing plan unless `force` is given.

-   FEATURE [code, docs]: Agent Working Copy Option "-C|--cwd"
    The new option `-C|--cwd <dir>` of all agents runs the agent tool in the working copy *dir*,
    while the agent keeps its own project context, e.g., a persistent clone per agent of a fleet,
    whose `cwd:` is relative to the fleet configuration file.

-   FEATURE [code, docs]: Configuration Override Scope
    A set `ASE_CONFIG_DIR` now enables the read-only configuration scope `override` of the file
    `$ASE_CONFIG_DIR/override.yaml`, read above `project` and `task` (but below `session`), e.g.
    for an agent fleet with its own `project.task.default.*` values.

-   FEATURE [code, docs]: Overridable Per-User Directories
    The new environment variables `ASE_CONFIG_DIR` and `ASE_STATE_DIR` (falling back to
    `ASE_CONFIG_DIR`) override the per-user configuration resp. state directory, e.g. to run
    an agent fleet with its own user configuration inside a dedicated base directory.

-   FEATURE [plugin, docs]: Prompt Cache Controller
    The new mod `ase-mods-cache.ts` shows the prompt cache state in the footer, SOFT auto-warms
    big idle caches, escalates cooling/cold caches above the prompt with HARD auto-warm buttons,
    and asks before cold sends, configured by the new `agent.cache.*` keys and operated by the new
    command `/ase-mods-auto-warm`.

-   FEATURE [plugin, docs]: Readable Vertical Tables
    The new mod `ase-mods-render-table.ts` redraws the tables which Claude Code draws vertically
    in a too narrow terminal as records with aligned keys and hanging-indented values, while
    wider terminals still get the regular table grids of Claude Code.

-   FEATURE [plugin]: Grounded Plan Editing
    The new option `--ground|-G` of `ase-task-edit` grounds the plan once per run in the project
    artifacts and the Internet/Web, serving its generation, its refinements, and the approach round
    of `--approach`, and is forwarded between `ase-task-edit` and `ase-task-grill` on their hand-offs.

-   FEATURE [code, docs]: Plan Grilling Agent
    The new built-in agent `ase agent griller` grills the plans of the `DRAFTED` tasks explicitly
    assigned to it via `ase-task-grill --ground --auto` (up to 3 rounds, stopping early on `MUST`,
    with `--diff`), and puts them back into `DRAFTED`, unassigned (`DRAFTED` > `PLANNING` > `DRAFTED`).

-   FEATURE [code, docs]: Resizable Task Board Lanes
    In the task lanes view of both boards, `+`/`-` resize the selected lane against its neighbor lane
    and `0` resets the lane heights of its phase, while the web board additionally offers a grip bar
    between the lanes for resizing by dragging (persisted in `.ase/board.yaml`).

-   FEATURE [plugin, docs]: Change Set to Task
    The new `ase-repo-task` skill reverse-engineers a change set (staged, unstaged, `--branch`, or
    `--commit`), optionally narrowed to a scope topic, into a new task plan (or only its `--focus`
    sections), precise enough for a re-implementation yielding a similar change set.

-   FEATURE [plugin, code]: Plan Diff after Grilling
    The new option `--diff|-d` of `ase-task-grill` shows, before the next-step dialog, the cumulative
    change of the plan body by all rounds as a unified diff (e.g. to review `--auto` answers),
    computed deterministically by the new MCP tool `ase_text_diff`.

-   FEATURE [plugin]: Automatic Grilling
    The new options `--grill-auto|-a` of `ase-code-edit` and `ase-spec-edit` (implying `--grill`) and
    `--auto|-a` of `ase-task-grill` pick every `★` answer instead of asking, leaving questions without a
    recommendation unanswered. The short option of `--approach` in both edit skills moves to `-A`.

-   FEATURE [plugin, docs]: Recommended Answers in Grilling Tables
    Besides the `⚑` current decision state, grilling tables now mark the answer critically judged best
    (judge-first, context before world knowledge) with `★`, if any. Unaddressed `ase-task-grill`
    questions accept it, and the blue hover cards show `WHAT:` details and `WHY ★:`/`WHY NOT ★:`
    rationales.

-   FEATURE [plugin, docs]: Answer Details in Grilling Tables
    The grilling skills optionally pass a 3-4 sentence detail per question and answer to the new mod
    tool `ase_mods_grill_details`, and the latest grilling table reveals it in a framed card, titled
    with the number, focus, and topic of the question resp. the short response and label of the
    answer, while the pointer hovers over the question resp. answer.

-   FEATURE [code, docs]: Interactive Configuration Editor
    The new `ase config ui` opens a terminal UI with a parameter view (all keys, values, and scopes)
    and a scope view (per-scope YAML), toggled by `v`, where a modal edits a value on any writable
    scope (toggle, pull-down, or input field) and stores it immediately, and `e` edits a scope file.

-   FEATURE [code, docs]: SpecBook Omit, Fetch, and Search
    `ase spec export|preview` (and `ase_specbook_export`) gained `-O|--omit <aspect>[,...]` to leave
    out diagrams and overlong cells, all `ase spec` sub-commands (and `ase_specbook_*`) gained
    `-F|--fetch never|auto|always` for the remote schemas, and the new `ase spec search [<term> ...]`
    (and `ase_specbook_search`) finds shareable schemas.

-   IMPROVEMENT [build]: Quiet Plugin Validation
    The `claude plugin validate` step of the plugin linting, now a portable JavaScript-based
    task `lint-claude` (working also under Windows), shows its output only on failure.

-   IMPROVEMENT [code, docs]: Revision Check for Issue Tracker Stores
    The new optional storage plugin method `taskRevision` lets the GitHub, GitLab, and Gitea
    plugins refuse a conditional save (resp. retry a part update) of an issue changed meanwhile.

-   IMPROVEMENT [code, docs, plugin]: Configuration Editor as "ase config edit"
    The terminal UI of `ase config ui` is renamed to `ase config edit`, replacing the former
    `$EDITOR`-based `ase config edit`, whose function remains as the key `e` in the scope view.

-   IMPROVEMENT [code, docs]: Context Tokens in Statusline Context Bar
    The statusline placeholder `%c` now appends the current context tokens to its progress bar and
    percentage.

-   IMPROVEMENT [code, docs]: Per-User/Per-Browser Task Board Display State
    The display state of the task boards now moves from `.ase/board.yaml` per project into the
    per-user state directory (terminal board) resp. the local storage of each browser (web board),
    applied live to all other open boards of the user resp. browser, except their own view.

-   IMPROVEMENT [plugin]: Focused Grounding
    `--ground` of `ase-code-edit`, `ase-spec-edit`, `ase-task-implement`, and `ase-task-grill` now
    focuses especially on special, less known terms and on potentially outdated aspects: explicit
    search targets, Web facts judged by date or version, and `TERM`/`CURRENT`/`OUTDATED` labels.

-   IMPROVEMENT [plugin]: Highlighted Grilling Markers
    The function hooks module now renders the `★` (recommendation) and `⚑` (current decision)
    markers in the grilling tables and the texts of their hover cards in red resp. blue
    (both in red on a picked answer resp. selected question line).

-   IMPROVEMENT [plugin, docs]: Approach Selection as Grilling Round
    `--approach` of `ase-code-edit`, `ase-spec-edit`, and `ase-task-edit` now runs an approach round of
    grilling (1-4 approach questions, never finished early): standalone `GRILLING (approach)`, or with
    `--grill` the `GRILLING ROUND 0/L (approach)` before the regular rounds. Also fixed `-a` in README.

-   IMPROVEMENT [plugin]: Factual Grilling Summary
    The summary in front of the grilling tables is now prefixed with a bold `SUMMARY:` and states
    only the facts, without any lead-in like "The edit adds" or "The task does".

-   IMPROVEMENT [plugin]: Consistent Approach Short Option
    The short option of `--approach` of `ase-task-edit` moves from `-a` to `-A`, too,
    aligning it with `ase-code-edit` and `ase-spec-edit`.

-   IMPROVEMENT [plugin, docs]: Consistent Ground Short Option
    The short option of `--ground` of `ase-meta-{eli5,proximity,quotes}` moves from `-g` to `-G`,
    aligning it with all other skills providing `--ground`.

-   IMPROVEMENT [plugin]: Dimension-Wise Grounding Beyond Grilling
    Grounding (`ase-common-ground.md`) now runs per dimension `WHAT`, `HOW`, `WHEN` in parallel
    sub-agents (local artifacts, plus at most 5 iterative web searches), and the new option
    `--ground` (formerly `--grill-ground`) grounds the entire `ase-code-edit`, `ase-spec-edit`, and
    `ase-task-implement` operation, not only the grilling.

-   IMPROVEMENT [plugin]: Subject Summary Above Grilling Tables
    Every grilling table is now preceded by a short paragraph, which briefly summarizes what the
    grilled subject is about (the what only, not the why).

-   IMPROVEMENT [code, docs]: Untracked Usage Hint in Statistics View
    Without any usage attachment within the time range, the `Usage` and `Top-5 Tasks` frames of the
    task board statistics view show "no tracked usage data available (see telemetry.enabled)", and
    `Finished Tasks` shows `n/a` for its averages, instead of misleading zero values.

-   IMPROVEMENT [plugin]: Uniform Inline Image Title
    The mod now titles the diagrams of `ase_mods_diagram` "Inline Image Rendering" as well,
    instead of "Inline Diagram Rendering".

-   IMPROVEMENT [code]: Periodic Statusline Refresh
    `ase setup statusline activate` now adds `"refreshInterval": 10` for Claude Code, so the
    statusline also catches up with changes raising no event-driven update (like native commands).

-   BUGFIX [plugin]: Grilling of Design/Verification Only
    The skill `ase-task-grill` now lowers `--until MUST` to `SHOULD` when `SPECIFICATION` is not
    in focus, so `--focus HOW|WHEN` no longer stops before asking anything, and no longer saves
    (and bumps `Modified:` of) an unchanged plan.

-   BUGFIX [plugin]: Inline Image Rendering on Image-Dropping Engines (#127)
    The mod `ase-mods-render-image.ts` now always takes the PNG of `ase_rasterize` from a temporary
    file, as some Claude Code versions drop the image blocks of `$.mcp.call`, which yielded
    `ERROR: [Cells: WxH]` instead of the image.

-   BUGFIX [code]: Web Board Drag & Drop in Off-Screen Web Views
    The web board now drags task boxes onto lanes through pointer events instead of HTML5 drag & drop,
    which off-screen rendering web views (like the one of the Herdr desktop app) do not support,
    with a floating clone of the task box following the pointer (ESC cancels).

-   BUGFIX [code, docs]: View Changes Not Shared Across Web Boards
    Switching the view of a web task board via `v` now immediately switches all other open web
    boards of the project, too, like the toggling of the titles via `t` already did.

-   BUGFIX [code]: Task Board Header Damaged in Ghostty
    `ase task board` now enters raw mode before Ink queries the kitty keyboard protocol, so the
    echoed response of terminals like Ghostty no longer shifts the first frame and blanks the header.

-   BUGFIX [plugin]: Mod Validation Against Claude Code 2.1.325
    The mod modules now import each other without the `.ts` suffix, which `claude plugin validate`
    refuses without `allowImportingTsExtensions`, and type the new result objects of
    `$.model.complete` and `$.model.fork` (instead of a string resp. `null`).

2.0.12 (2026-11-09)
-------------------

-   FEATURE [code, plugin, docs]: Text Art for Terminals without Graphics
    `ase util rasterize --format text` and `ase_rasterize` with `output` `text` render Unicode
    half-block text art with ANSI truecolor, used by format `auto` without a graphics protocol, and
    by `ase_mods_render_image` on terminals without inline images (lacking `ase_mods_diagram`).

-   IMPROVEMENT [plugin]: Implicit Image Background
    The `background` parameter of the tools `ase_mods_render_image` and `ase_mods_diagram` now
    tells the model to not pass it implicitly, but only on request or when the default fails.

-   BUGFIX [plugin]: Sporadically Blank Inline Images
    The mod now draws the image of `ase_mods_render_image` and `ase_mods_diagram` only for the
    resolved call, and sends it again shortly after drawing, as the terminal sporadically
    missed its transmission and showed a blank box instead.

2.0.11 (2026-11-09)
-------------------

-   FEATURE [code, plugin, docs]: Automatic Diagram Format
    The new default `auto` of `agent.diagram.format` lets the session-start hook probe whether the
    terminal can show inline images (Kitty or Ghostty, directly or through tmux with passthrough),
    resolving it into `image` or `text`, with the probe result exported as `<ase-diagram-probe/>`.

-   FEATURE [code, plugin, docs]: Automatic Diagram Theme
    The new default `auto` of `agent.diagram.theme` (and `--theme` of `ase util diagram`) probes on
    rendering `$ASE_TERM_THEME`, `$COLORFGBG`, the Claude Code theme, and the system appearance
    (macOS, Windows, GNOME), resolving it into `light` or `dark`.

-   BUGFIX [code]: Blank Inline Images
    The `maximum` of `ase_rasterize` now fits the image exactly to its pixel size, as the zoom
    rounded it up beyond (like 2049 instead of 2048 pixels), so the mods showed a blank box.

2.0.10 (2026-11-09)
-------------------

-   FEATURE [code, docs]: SVG Rasterizing
    The new `ase util rasterize` command and MCP tool `ase_rasterize` rasterize an SVG document
    or PNG/GIF/JPEG image (from file, or raw, `data:` URL, or base64 data) via resvg (WebAssembly,
    with bundled fonts) into PNG or auto-detected Kitty, iTerm2, or SIXEL terminal graphics, with
    scaling into the terminal (sized by `--width`/`--height`), background, and `--smart` CSS
    variable resolving, where the MCP tool rasterizes off the event loop in a worker thread.
    NOTICE: On some Terminals (like Herdr) Kitty Graphics Protocol is supported but Claude
    Code needs `CLAUDE_CODE_FORCE_TERMINAL_IMAGES=1` to be set to really use it!

-   FEATURE [plugin, docs]: Inline Image Rendering
    The new mod `ase-mods-render-image.ts` provides the tool `ase_mods_render_image`, which shows
    an SVG/PNG/GIF/JPEG image, rasterized via `ase_rasterize` and fitted into the terminal width
    (or into requested cells), inline below its tool call row, rasterized again on each width
    change, and rasterized again with fewer pixels when its PNG is above 2 MiB.

-   FEATURE [plugin, docs]: Inline Diagram Rendering
    The image rendering mod additionally provides the tool `ase_mods_diagram`, which renders a
    Mermaid or D2 diagram via `ase_diagram` into SVG and shows it inline as an image. The skills
    use it for their diagrams when available and `agent.diagram.format` is `image` (the
    default), else the ASCII diagrams of `ase-meta-diagram`.

-   FEATURE [code, plugin, docs]: Diagram Theming
    The new `agent.diagram.theme` (`light`/`dark`) and `agent.diagram.tone` (one or two colors,
    default `#336699` plus its derived complement) style the Mermaid and D2 SVG renderings after
    SpecBook (also via `--theme`/`--tone`), in the bundled font, with every custom color replaced
    by its perceptually nearest (OKLab) theme color, so the model is told not to style colors.

-   IMPROVEMENT [code, plugin, docs]: Narrow Diagram Layouts
    The skills and the diagram tools now ask for narrow and tall diagrams (at most 4 nodes side
    by side, siblings wrapped via `subgraph` with `direction LR` resp. `grid-columns`), as wide
    ones get downscaled to the terminal width, and D2 SVGs use a padding of 20 instead of 100.

2.0.9 (2026-11-08)
------------------

-   FEATURE [plugin, docs]: Change Set Import
    The new `ase-repo-import` skill imports a pull/merge request or commit of GitHub, GitLab, or
    Gitea (by URL or `#<number>`), or a patch file, into the working copy as unstaged and untracked
    files, merged with local changes. Conflicts are resolved semantically, remaining ones keep their
    markers and are reported as a TODO, and the change set is summarized with its changed files.

-   FEATURE [plugin, code, docs]: Skill Command Aliases
    The new `ase alias` command and `ase-meta-alias` skill manage per-user and per-project full
    aliases (`/foo-bar` for any skill command line, provided as generated shim skills), option
    aliases (`--custom` for several options), and option defaults of the skills, while the option
    parser now accepts the negation `--no-x` of every option `--x` to drop an injected option.

-   IMPROVEMENT [docs]: VCS as Sibling Project on the Website
    The "Sibling Projects" section of the website now also lists VCS, the worktree management
    for Git repositories, used by RSE with ASE.

-   IMPROVEMENT [docs]: GitHub Discussions on the Website
    The website now links the GitHub Discussions of ASE through a hint in the landing page
    introduction, an entry in the "Project" pull-down of the header, the footer of all pages, and
    the introduction of the "Get Started" section of the usage page.

-   IMPROVEMENT [code]: Placement of Parts in Task Dissection
    The skill `ase-task-dissect` now places the parts via `Group:` and `After:`: a task within an
    epic is replaced by its parts (re-wiring its successors and deleting it), any other task becomes
    the explicit epic of its parts. Each part lists its direct dependencies in `After:`, while the
    root parts inherit the `After:` predecessors of the task.

-   BUGFIX [code]: Responsive Service during SpecBook Lint and Export
    The MCP tools `ase_specbook_lint` and `ase_specbook_export` now run the CPU-bound SpecBook
    processing in a worker thread, so it no longer blocks parallel tool calls and the health
    probes of the MCP bridge. The CLI commands `ase spec lint|export` stay in-process.

-   BUGFIX [code, docs]: Fewer Lost Requests in MCP Bridge
    On a failed HTTP send, `ase mcp` now re-sends a message once over a broken connection and
    answers a still failing request with a JSON-RPC error, instead of dropping it and letting the
    agent tool hang until its idle timeout. The service raises its keep-alive timeout to 65s.

-   BUGFIX [code, docs]: Answer Requests on Lost Response Streams in MCP Bridge
    `ase mcp` now answers a request with a JSON-RPC error if its response stream ends without its
    response, e.g. as the service vanished during a tool call, instead of letting the agent tool
    hang until its idle timeout. The request is not re-sent, as its outcome is unknown.

-   BUGFIX [code]: Reliable Stop of Service
    `ase service stop` now waits for the stopping service to clear its persisted port, instead of
    also clearing it, which let the command frequently fail with `Lock file is already being held`.

-   BUGFIX [code]: Unclipped Border of Selected Lane in Web Task Board
    The lanes view now leaves room within its scroll container for the bold border of the selected
    lane, which was clipped by one pixel at the outer edges, also when scrolling horizontally.

2.0.8 (2026-11-07)
------------------

-   IMPROVEMENT [code, docs]: Dark Mode of Web Task Board
    The new configuration `board.web.theme` selects the color theme `light`, `dark`, or `auto`
    (default, following the operating system or browser) of the web board, including its task
    dialog and task viewer. The key `L` cycles the three themes, remembered in the current browser
    until cycled back to the configured one.

-   IMPROVEMENT [code, docs]: Diff of Task Changes in Task Boards
    The task dialog of `ase task board` now shows the last change of the plan as a diff in its
    plan tab, in the rendered look, with colored lines and inverse changed words, until `#`
    clears it or a next change replaces it. Closing the dialog or switching the task drops it.

-   IMPROVEMENT [code, docs]: Standalone Task Viewer of Task Boards
    The new option `--task`|`-T` of `ase task board` shows only the task dialog of the given task,
    spanning the entire window and following all its changes, as a task viewer and watcher. The
    terminal board quits on `q`, the web board stays open. `--text` prints the plan of the task.

-   IMPROVEMENT [code, docs]: Interactive Band for Task Editing
    The new option `--interactive`|`-i` of `ase-task-edit` shows the plan in a band above the prompt,
    instead of printing it and showing a dialog, which follows all changes of the plan, keeps its
    scroll position, shows the last change as a unified diff with line numbers (until `##` at the
    prompt), and closes on `DONE`, `GRILL`, `DRAFT`, `IMPLEMENT`, or `CANCEL` at the prompt.

-   IMPROVEMENT [code, docs]: Section Focus for Task Editing and Grilling
    The new option `--focus`|`-f` of `ase-task-edit` edits and shows only the given plan sections
    (without frontmatter and title), and is forwarded on the hand-offs to `ase-task-grill` and back.
    The same option of `ase-task-grill` additionally accepts the synonyms `WHAT`, `HOW`, `VERIFY`,
    and `WHEN`, matches upper-case only, and warns on answers changing sections outside the focus.

-   IMPROVEMENT [code, docs]: Quiet Option for Task Editing and Grilling
    The new option `--quiet`|`-q` of `ase-task-edit` suppresses the printing of the resulting plan
    and of `ase-task-grill` the `PLAN CHANGES` box at the end of a round, while status lines and
    dialogs stay. It is forwarded on the hand-offs between both skills, so a quiet refinement
    stays quiet when switching between them.

-   BUGFIX [code]: Server Probe with Foreign Dispatcher
    The server probe of `ase agent relay|task store start|status|stop` and the insecure relay and
    task store clients now send requests with an `undici` dispatcher through the `fetch` of the npm
    `undici` instead of the built-in one of Node, whose bundled `undici` rejected it (issue #116).

-   REFACTOR [code, infr]: Unified Mods Filenames
    The modules `ase-mods-evaluate.ts` and `ase-mods-grill.ts` of `plugin/mods/` are renamed to
    `ase-mods-meta-evaluate.ts` resp. `ase-mods-task-grill.ts`, matching the naming of the other mods.

-   UPDATE [infr]: NPM dependencies
    Updated NPM dependencies.

2.0.7 (2026-11-04)
------------------

-   FEATURE [code, docs]: Model Selection of Agents
    The new definition option `-M`|`--model` of all agents (also `model` of the definition files and
    of the sections `default` and per agent of a fleet) selects the model of the agent tool, either
    for all tasks, or as `<size>=<model>` pairs per `Effort:` size of the task (like
    `XS=haiku,*=sonnet`), while the new hook `model` of a definition can override it per task.

-   FEATURE [code, docs]: Partial Staging Skill
    The new skill `ase-repo-stage` stages only the working copy changes belonging to a topic, the
    last `CHANGELOG.md` entry (`--entry`), the last turn (`--turn`), or the session (`--session`),
    splitting mixed hunks, checks that the staged state builds on its own (optionally in a temporary
    worktree), and optionally chains into `ase-repo-changelog` and `ase-repo-commit`.

-   IMPROVEMENT [code, docs]: Verification Levels for Edit Skills
    The boolean option `--verify`|`-v` of `ase-code-edit` and `ase-spec-edit` now takes a level:
    `none` (former default), `light` (new default: lint, build, and regression tests resp. SpecBook
    lint), or `full` (additionally ad-hoc manual tests), also steering the grilling questions. Both
    skills now fix and re-verify for at most ten rounds and list the remaining failures.

-   IMPROVEMENT [code, docs]: ChangeLog Entries in File Style
    The skill `ase-repo-changelog` now follows the style of the existing entries instead of a fixed
    60-80 character summary, keeps each entry within about 5 lines, writes the section via `Edit`
    (so its changes show up as a diff), and triggers on prompts like "add a changelog entry".

-   IMPROVEMENT [code]: Free-Text Replies in Next-Step Dialogs
    The next-step dialogs of `ase-task-implement`, `ase-task-integrate`, `ase-task-grill`,
    `ase-task-reboot`, and `ase-task-condense` now accept a free-text reply as an implicit `DONE`:
    the skill finishes, and the text is then handled as a regular request, instead of the dialog
    being re-opened with an "Invalid option selected!" error.

-   IMPROVEMENT [code]: Commit Message Skill Activation
    The frontmatter description of `ase-repo-commit` now lists trigger phrases (like "write" or
    "propose" a "commit message"), so the skill is activated under more circumstances.

-   IMPROVEMENT [code]: find(1) Fallback for Source Resolution
    `ase-code-lint` now resolves directory and wildcard source references with `find` via `Bash`
    (newly allowed) if the `Glob` tool is not available, to support foreign LLMs.

-   BUGFIX [code]: Gitea Issue Dependencies Content-Type
    The Gitea task store plugin (`ase-task-store-plugin-gitea.ts`) now sends the issue dependency
    create and remove requests with `Content-Type: application/json`, fixing the HTTP 422 errors
    against Forgejo/Gitea.

-   BUGFIX [code]: Silent parallel sub-agents
    Forbid any output while concurrently dispatched sub-agents report back one by one, as Claude
    Code runs them in the background despite `run_in_background: false`, so skills like
    `ase-code-lint` and `ase-docs-proofread` no longer print progress messages per returned batch
    (`ase-control.md`).

-   BUGFIX [code]: Skill Started Message First
    `ase-skill.md` now requires the "skill started" message as the very first output, before any
    tool call (including `ase_getopt`) and also for skills invoked via the `Skill` tool, so that
    "do not output anything" instructions of later steps no longer suppress or defer it.

-   BUGFIX [code]: Synopsis Band Continuation Indentation
    The continuation lines of the skill synopsis in the hint band are now indented by 2 instead of
    4 spaces, so they align with the command after the prompt marker.

-   UPDATE [infr]: NPM dependencies
    Updated NPM dependencies.

2.0.6 (2026-11-02)
------------------

-   FEATURE [code]: Sortable Decision Matrix
    The Claude Code function hooks module (new `plugin/mods/ase-mods-evaluate.ts`) now redraws the
    decision matrix of `ase-meta-evaluate` as a grid, with the best alternatives in blue and bold,
    and with header cell buttons sorting the criteria rows by their column. The Markdown table row
    parsing is shared with the grilling table. Needs `CLAUDE_CODE_ENABLE_FUNCTION_HOOKS=1`.

-   IMPROVEMENT [code]: SPACE Switches from Find and Browse to Compose
    In the intent help and the manpage browser of the Claude Code function hooks module, SPACE now
    takes over the command of the selected skill and switches over to the synopsis form, as if
    RETURN and `!!` were pressed. Hence, SPACE no longer scrolls the intent help details (`b`/`f`
    still do) and no longer extends the filter of the manpage browser.

-   IMPROVEMENT [code, docs]: Function Hooks Enabled by `ase setup`
    For `--tool claude`, `ase setup install` and `ase setup update` now enable the function hooks
    of the plugin-shipped mods by writing `"CLAUDE_CODE_ENABLE_FUNCTION_HOOKS": "1"` into the `env`
    of the `settings.json` of the installation scope, `ase setup uninstall` removes it again, and
    `ase setup status` reports it as `FUNCTIONHOOKS`, while a foreign value is preserved.

-   IMPROVEMENT [code, docs]: Plugin Icon for Claude Code Plugin Validation
    The plugin now ships a square `plugin/.claude-plugin/icon.png` (1024x1024), rendered from the
    new `docs/ase-icon.svg` (the ASE logo centered on a white square), so the newer Claude Code
    `claude plugin validate` no longer warns about the missing icon (`ICON_MISSING`).

-   IMPROVEMENT [docs]: Per-Feature Agent Tool Support Matrix on Compat Page
    The compatibility section of the GitHub Pages site (`pages/src/components/Section-Compat.astro`)
    now carries a detail table with the support score (-2 to +2) of each ASE feature on each of the
    nine surfaces (CLI, IDE, and App) of Anthropic Claude Code, GitHub Copilot, and OpenAI Codex,
    plus the per-surface score sums.

-   IMPROVEMENT [infr]: Faster Plugin Mirroring in `tool` Build
    The `build-plugin` target of `tool/etc/stx.conf` now mirrors `plugin/` and `.claude-plugin/`
    via `syncdir` of the new development dependency `sync-directory`, excluding `node_modules` and
    the other unwanted parts already during the traversal, instead of copying everything and then
    removing the excluded parts again (7.9s down to 0.6s).

-   IMPROVEMENT [code]: Flicker-Free Terminal Task Board in tmux Popups
    The terminal UI of `ase task board` (`tool/src/ase-task-board-tui.ts`) now renders
    incrementally, rewriting only the changed lines of a frame, which no longer flickers in
    terminals without synchronized output (DEC mode 2026), like tmux popups, and erases the tail
    of each changed line only after its text (via the new dependency `string-width`).

-   BUGFIX [code]: Clamp Task Board Graph Viewport to Shown Graph
    The scroll position of the graph and flow views of the terminal task board
    (`tool/src/ase-task-board-tui-model.ts`) is shared by both graphs, so a position carried over
    from the other graph could show only the tail of the current one. The viewport is now kept
    within the bounds of the shown graph.

-   FEATURE [code, docs]: Specification Query via SpecBook 1.6.1
    The new CLI command `ase spec query` and MCP tool `ase_specbook_query` (`tool/src/ase-spec.ts`)
    query the validated specification (or the effective schema configuration) via the new `load()`
    API of SpecBook with an XPath-like ASTq selector, writing JSON, JSON5, YAML, or TOON. The meta
    file `ase-format-spec.md` and the skill `ase-spec-activate` point the agents onto it.

-   IMPROVEMENT [code, docs]: SpecBook 1.6 Alignment
    For SpecBook 1.6.1, `project.artifact.spec.schema` passes bundled and remote entries through to
    SpecBook, `ase spec init` got `-s`/`--sample`, `ase spec export`/`preview` and
    `ase_specbook_export` got `-S`/`--schema`, and the exports re-base Markdown image references.
    The default of `project.artifact.spec.files` changed to `**/*.{md,txt,svg,png,jpg}`.

-   UPDATE [infr]: NPM dependencies
    Updated NPM dependencies.

2.0.5 (2026-10-24)
------------------

-   FEATURE [code]: Intent Help in the Prompt via `!!` Suffix
    The Claude Code function hooks module (`plugin/mods/`, early access) now matches a prompt
    suffixed with a blank and `!!` as an intent against the help of all ASE skills and shows the
    proposed skill commands in a master/detail view in the band above the prompt, where RETURN
    picks a command, `//` switches over to the manpage browser, and `!!` restores the prompt.

-   FEATURE [code]: Synopsis Form in the Prompt via `!!` Suffix
    The Claude Code function hooks module now shows, for a skill command suffixed with `!!`, the
    SYNOPSIS of its manual page as a form in the band above the prompt, prefilled with the already
    typed options and arguments. LEFT/RIGHT steps through them, SPACE toggles and RETURN edits them,
    `!!` takes over the composed command into the prompt, and BACKSPACE cancels.

-   FEATURE [code]: Manual Band in the Prompt via `//` Suffix
    The Claude Code function hooks module now toggles, for a skill command suffixed with a blank
    and `//`, the entire manual page of the skill in the band above the prompt, while the command
    can be typed on. The band closes once the prompt no longer starts with the skill command, the
    synopsis form opens, or the prompt is submitted.

-   FEATURE [code]: Manpage Browser in the Prompt via `//` Suffix
    The Claude Code function hooks module now shows, for a prompt of just `//` (or of a free text
    suffixed with a blank and `//`), a browser of the manual pages of all skills in the band above
    the prompt, filtered by a fuzzy search (like `ase man`), where RETURN takes over the command of
    the selected skill, `!!` switches over to the intent help, and `//` closes the browser.

-   FEATURE [code]: Hint Band in the Prompt for Skill Commands
    The Claude Code function hooks module (`ase-mods-help-hint.ts`) now shows, for a prompt
    starting with a skill command, the entire argument hint of the skill, wrapped over multiple
    lines, in the band above the prompt, instead of the truncated one-line argument hint of
    Claude Code, which is dropped for the skills.

-   FEATURE [docs]: Terminology Section on the Website
    The website now provides a terminology section within the design page, with the term
    definitions imported at build-time from `pages/src/data/terminology.md`.

-   IMPROVEMENT [code]: Intent Matching of `ase-help-intent` by NAME and SYNOPSIS
    `ase-help-intent` now judges the fit of a skill to the intent primarily by its `SCENARIOS`
    and `DESCRIPTION` sections, and additionally secondarily by its `NAME` and `SYNOPSIS` sections.

-   IMPROVEMENT [code]: Boxing Override via `--force` in `ase-code-lint` and `ase-spec-lint`
    `ase-code-lint` and `ase-spec-lint` now accept `--force`/`-f` to ignore the project boxing
    entirely: they lint a project with `black` boxing, and show the full unified diffs and default
    to the `LOW` severity floor for a project with `grey` boxing. An explicit `--severity` now only
    overrides the `grey` floor and no longer lifts the `black` skip.

-   IMPROVEMENT [code]: Inline Help Hints in the Session Start Context
    The `ase hook` session start context now hints at the `!!` suffix for inline skill command
    proposals and composition (formerly `??`), and at the `//` suffix for inline skill manpage
    lookup and browsing.

-   UPDATE [infr]: Upgrade of NPM Dependencies
    The dependency versions of the `package.json` files of `plugin/`, `tool/`, and `pages/`
    were upgraded.

-   CLEANUP [code]: Polishing of the Claude Code Function Hooks Module
    The rendering, formatting, and comments of the `plugin/mods/` modules were cleaned up.

-   REFACTOR [code,infr]: Split of the Claude Code Function Hooks Module
    The single module `plugin/mods/ase-mods.ts` is now split into the hooking infrastructure
    `ase-mods.ts` (the only module loaded by the engine), the shared parts `ase-mods-common.ts`,
    the grill table `ase-mods-grill.ts`, the intent help `ase-mods-help-find.ts`, and the synopsis
    form `ase-mods-help-compose.ts`. `AGENTS.md` reflects the new module layout.

2.0.4 (2026-10-21)
------------------

-   FEATURE [code,docs]: Specification Linting via `ase-spec-lint`
    The new skill `ase-spec-lint` lints the SpecBook-based specification like `ase-code-lint` lints
    the source code (same sub-agent approach and options), checking the ten aspects `S01 SYNTAX`
    to `S10 COMPLETENESS`, from formatting to logical gaps and sufficiency for an implementation.
    `ase spec lint` and `ase_specbook_lint` can now additionally lint the Markdown (`--markdown`).

-   FEATURE [code,docs]: Interactive Manual Page Browser
    `ase man` now opens an interactive, Ink-based manual page browser in the terminal, with a
    search, the grouped catalog of all skills and CLI commands, and the rendered, syntax-highlighted
    manual pages with followable references (plain text output without a terminal). The manual
    pages are now shipped as Markdown in `dst/man/` only, no longer rendered into roff format.

-   FEATURE [code,docs]: Specification Initialization via `ase spec init`
    The new command `ase spec init` resembles `specbook init` through the embedded *SpecBook* API:
    it creates the absent specification Markdown files of `project.artifact.spec.schema` below
    `project.artifact.spec.basedir`, each with its frontmatter and artifact headings, but no
    `.specbook.yaml`, as ASE keeps these options in its own configuration.

-   IMPROVEMENT [code]: Branch Changeset Worktree Cleanup after Implementation
    `ase-task-implement` now removes the worktree `.ase/worktree/<name>` it newly created for a
    `branch:` changeset after the commit, so the branch can be checked out elsewhere. Pre-existing
    worktrees and worktrees with uncommitted changes are kept, and the new option
    `--no-cleanup`|`-K` keeps the worktree, like the same option of `ase-task-integrate`.

-   IMPROVEMENT [code]: No Co-Authored-By Trailers in Commit Messages
    `ase-repo-merge` and `ase-task-implement` now explicitly instruct the agent to never add the
    noisy `Co-Authored-By` trailers to the commit messages they craft, and `ase-repo-commit` carries
    the same rule for its proposed commit message.

-   IMPROVEMENT [code,infr]: Linting of the Plugin Agent Files
    The plugin lint targets (markdownlint and eslint) now also cover `plugin/agents/*.md`, with the
    same eslint relaxations as for the skills, and the `+ <n/>` line wraps in the agents
    `ase-code-lint`, `ase-docs-proofread`, and `ase-docs-refine`, which Markdown parsed as list
    items, were re-wrapped. `AGENTS.md` reflects the extended lint scope.

-   BUGFIX [code]: Direct NPM Registry Version Check of `ase setup update`
    `ase setup update` now queries the NPM registry directly for the latest ASE version, instead
    of relying on the cached, at most hourly check of *update-notifier*, which let it regularly
    report the current version as the latest one. Only if the registry query fails, it falls back
    to the cached check.

-   BUGFIX [docs]: Website Menu Item Overlap in Narrow Renderings
    The website header (`Section-Header.astro`) and its navigation entries (`Widget-Nav-Entry.astro`)
    no longer let menu items overlap each other in narrow viewport widths.

-   BUGFIX [code,docs]: Full SpecBook Standard Schema for `ase spec`
    The schema configuration entry `std` of `project.artifact.spec.schema` now names the full
    standard schema bundled with *SpecBook* instead of the agent-compressed meta file
    `ase-format-specbook.yaml`, so `ase spec export`/`preview` again render the diagrams, and
    `ase spec lint` and `ase_specbook_lint` again check the references and value formats.

-   UPDATE [infr]: NPM dependencies
    Updated NPM dependencies.

2.0.3 (2026-10-19)
------------------

-   IMPROVEMENT [code]: Explicit Severity Floor Overrules the Project Boxing
    `ase-code-lint` and `ase-code-analyze` now default `--severity` to `AUTO` (`MEDIUM` for
    `grey` boxing, `LOW` otherwise), like `ase-repo-review`. In all three skills, an explicit
    floor now wins over the boxing: it lifts the `MEDIUM` floor of `grey` and the skip of
    `black`, so `-S LOW` acts on all findings, while the boxing still limits the exposed internals.

-   IMPROVEMENT [code]: Extra Sanity Checks in the Hook and Config Handling
    `ase hook` now rejects the session ids `.` and `..`, and the `ConfigMCP` getter of
    `ase-config` now fails with an error for a key which is not a leaf key.

-   IMPROVEMENT [docs]: Website Setup Section Cleanup and New Typing Demo
    The Setup section of the website documents the configuration key `project.users` and derives
    its per-tool tabs from a single helper, the scroll mark hint of the header was corrected, and
    the typing demo was re-rendered.

-   IMPROVEMENT [docs,infr]: README and AGENTS Reflect the Latest Implementation State
    `README.md` and `AGENTS.md` were updated to describe the current repository layout, CLI
    commands, and features.

-   IMPROVEMENT [code]: Stricter Option and Environment Handling
    The integer options of `ase statusline` now reject values with trailing garbage, an empty
    `CODEX_HOME` falls back to `~/.codex`, and `ase util diagram` validates its `--lang`,
    `--format`, and `--color-mode` options through the Commander `choices()` support.

-   BUGFIX [code]: Prompt Error Handling in the Claude Code Mod
    The function hooks module `ase-mods.ts` now ignores a prompt which is no longer accessible
    instead of failing with an unhandled error.

-   CLEANUP [code,infr]: ASCII Escapes and Comments
    The control character filter `sanitize` of the terminal task board popup now uses `\u{...}`
    escapes instead of literal invisible characters, and the comments of `stopEdit` and of
    `tool/etc/remark.mjs` were added resp. clarified.

-   CLEANUP [code,docs]: Formatting, Comments, and Redundancies in Tool, Mod, and Website
    Many formatting issues were fixed, unused `catch` bindings, redundant types, and the
    redundant `.cta-bar` style of `Widget-Sticky-CTA.astro` were removed, and the typing demo
    script and `detectColorMode` of `ase-util-diagram.ts` were simplified.

-   REFACTOR [code]: Split Large Modules into Smaller Parts
    `ase-task.ts` registers its CLI sub-commands and MCP tools through dedicated methods, and
    `ase-agent-definition-core.ts`, `ase-service.ts`, and `ase-task-board-tui-model.ts` factor
    out their oversized parts.

-   REFACTOR [code]: Common `memoize` for the Issue Task Store Plugins
    The GitHub, GitLab, and Gitea task store plugins share the promise caching helper `memoize`
    of `ase-task-store-issues.ts` instead of repeating it.

-   REFACTOR [code]: Common `Daemon` Helper for Port Allocation and Log Handling
    The port allocation and log file handling (`allocatePort`, `trimLog`, `readLogTail`, and
    `showLog`) moved from `Service` of `ase-service.ts` into the new `Daemon` class of
    `ase-lib-daemon-cli.ts`, which the background processes of all kinds now share.

-   REFACTOR [code]: Shared Helpers Instead of Duplicated Code
    `ase-service.ts` stops via a single `stopService`, `ase-statusline.ts` reuses `parseTool` of
    `ase-setup-common.ts` and splits its rendering into placeholder renderers, and the web task
    board client dispatches the dialog keys through a single `dialogKeys` table.

2.0.2 (2026-10-19)
------------------

-   IMPROVEMENT [code]: `ase-task-implement` Runs to Completion and Reports Decisions
    The skill no longer concludes while a plan point is unimplemented and decides undecided
    details itself instead of asking. It closes with the boxed summaries `OPEN POINTS` and
    `DECISIONS`, each omitted when empty.

-   IMPROVEMENT [code]: Missing Argument Detection in Skills
    The skills `ase-code-analyze`, `ase-code-lint`, and `ase-meta-quorum` now detect missing
    arguments up front instead of proceeding with an empty query.

-   IMPROVEMENT [code]: `ase-spec-edit` May Update an Existing ChangeLog
    Besides the `SPEC` artifacts, `ase-spec-edit` may now add an entry to an already existing
    `CHANGELOG.md` file.

-   IMPROVEMENT [code]: `ase-repo-changelog` Baseline Tag Instructions
    The baseline-tag instructions are reordered to read in a sensible order, and the artifact
    kind list no longer contains the removed kind `arch`.

-   IMPROVEMENT [docs]: Website Workflows Section and Task Board Screenshots
    The Workflows section renders better, the task board screenshots of the terminal UI were
    updated, agent screenshots of both task boards and new highlights were added, and the title
    hints at the task management and the autonomous agents.

-   IMPROVEMENT [code,docs]: Task Board Reminder of Hidden Key Hints
    While the key hint lines are hidden via `?`, the information line of both the terminal and
    the web task board now ends with the hint `?: show key hints`.

-   BUGFIX [code]: Secret Masking in the MCP Configuration Getter
    The `ConfigMCP` getter of `ase-config` now returns `***` instead of the value of a secret
    configuration key.

-   BUGFIX [code]: Issue Handling of the Analyzer and Edit Skills
    `ase-code-lint` dedupes and sorts by the file and first hunk line of the first change-set
    entry, `ase-code-edit` clears `<query/>` for an unknown issue id before the next `--loop`
    round, and `ase-arch-analyze` stores a `TRADEOFF` issue with the trade-off's own fields.

-   BUGFIX [code]: `ase-task-dissect` Collision Detection and `--force`
    The collision detection works again, and `--force` overwrites without failing.

-   BUGFIX [code]: Question Number Insertion in `ase-mods`
    When a question is clicked, only the last bare number in the prompt is replaced.

-   BUGFIX [code]: Web Task Board Busy Label and Build Hash
    The busy label of the edit prompt loading is correct, and `flow.js` is now part of the
    `BOARD_BUILD` hash.

-   CLEANUP [code]: Wording of Skills, Help Pages, and Meta Files
    Clarified the wording of the help pages of `ase-meta-quorum`, `ase-task-grill`,
    `ase-sync-reconcile`, `ase-help-skill`, `ase-task-list`, and `ase-code-edit`, of
    `ase-common-resolve.md`, and of the sample of `ase-meta-workflow`.

-   CLEANUP [code,docs]: Comment Cleanups
    Cleaned up the comments of `ase-mods`, the task board core, TUI control, and web client
    styles, `ase-util-diagram`, and the website components and data.

-   REFACTOR [code]: Web Task Board Edit Request Route
    The dedicated `/task/{id}/edit` route of the web task board server was removed: the web
    client now sends the edit prompt through the generic `/task/{id}/request` route.

-   REFACTOR [code]: Redundancy Removal
    Factored out the common parts of the GitHub, GitLab, and Gitea task store plugins into
    `ase-task-store-issues`, the `--tool` parsing of `ase-hook` into `ase-setup-common`, the
    `writeStdout` use in `ase-lib-server-cli` and `ase-util-diagram`, and code of the TUI model.

2.0.1 (2026-10-19)
------------------

-   FEATURE [tool,pages]: Preferred Service Port
    The new configuration key `project.service.port` (`project` scope only) sets the preferred port
    of the per-project background service: `ase service start` (also with `--foreground`) binds it
    if available, else warns and falls back to a random port out of `42000`..`44000` as before.

-   BUGFIX [tool]: Stale Update Notification
    The latest version check (`Version.latest()` of the session start hook and `ase setup`) now
    re-persists the cached update information of `update-notifier` only while it still denotes a
    version newer than the installed one (compared via `semver`), so a stale notice is no longer kept.

2.0.0 (2026-10-18)
------------------

-   FEATURE [plugin,tool]: Known Task Assignees
    The new configuration key `project.users` lists the known human assignees: an assignment
    (`ase task assign`, `ase-task-assign`) to a name neither listed nor of an agent present at the
    agent relay is still done, but warned about. Both task boards gained the assign popup of `A`:
    a free assignee field with a drop-down suggesting `none`, the users, and the agents.

-   FEATURE [tool]: Agent Graph View on the Task Boards
    Both task boards gained the view "agent graph" (after "agent logs"): the running agents as their
    cards plus the lifecycle states they observe (incoming), operate in (as dashed containers), write
    (success, failure, and verdict states), and gate on (dashed edges), with the agents of the same
    kind and mode merged into one card. The agents announce these states to the agent relay.

-   REFACTOR [plugin,pages]: Fold `ase-code-{craft,refactor,resolve}` into the Edit Skills
    The skills `ase-code-craft`, `ase-code-refactor`, and `ase-code-resolve` were removed: their
    approach selection moved into `ase-common-approach.md` and the edit skills, where
    `ase-task-edit` gained `--mode` and `--approach`, accepts bare analyzer issue ids like `P1`,
    and renamed `--dry` to `--unverified`, and `ase-code-edit`/`ase-spec-edit` gained `--approach`.

-   FEATURE [plugin,tool]: Task Effort Estimation
    Task plans now carry an optional `Effort:` key (T-shirt size `XS` to `XL` of human time, bound
    to the plan content by a hash), estimated by the new skill `ase-task-estimate` (with
    `--calibrate`) and the new agent `ase agent estimator`, and shown, filtered, and charted by
    task list, task view, and both task boards. `ase util mint` gained the type `nanoid`.

-   FEATURE [plugin,tool]: Grounded Task Research
    The new skill `ase-task-research` researches a topic (or the plan itself) by parallel Web
    searches grounded in the source artifacts of the project, appends the report to the `research`
    attachment of the task (`--refine` also refines the plan), and is driven headless by the new
    agent `ase agent researcher` via `research` requests (`ase task request` or key `R`).

-   BUGFIX [tool]: Task Board Drafts, Readiness, and Tag Guarding
    The terminal task board re-creates a draft kept after a failed save even if left unchanged, the
    `Open Tasks` statistics determine readiness against all tasks (not just the filtered ones), and
    an agent definition with `tag-success: none` is only accepted if its own `ready` hook guards it,
    so a definition based on e.g. `builtin:implementer` no longer processes a task again and again.

-   CLEANUP [tool]: Internal Refactorings
    Factored out the agent relay planning and section validation of `ase agent fleet`, the
    parameter resolution of agent definitions, the task board statistics computations, the
    configuration schema parse checks, and the NanoId-style hashing (into `ase-lib-hash`).

-   BUGFIX [tool]: Agent Process Management and Crash Recovery
    `ase agent fleet` stops an orphaned relay only if its process start time still matches, `ase
    agent <kind> start|status|stop` no longer act on an agent of another kind with the same
    `--name`, concurrent starts of the same agent are serialized, and the crash recovery tags a
    task whose `finish` hook never ran as failed instead of processed.

-   FEATURE [tool]: Unix Manual Pages for All CLI Commands
    The `ase` CLI now ships Unix manual pages for all its commands (e.g. `ase-agent-fleet`(1)),
    written in Markdown (`tool/man/*.md`), rendered via *remark-man*, installed by npm, and shown
    by the new `ase man` command (e.g. `ase man agent fleet`). They replace `docs/usage-tool.md`.

-   FEATURE [tool]: Assignee Badges on Task Board Cards
    The cards of the lanes and graph views of both task boards now also show the assignee of a
    task on their top border (` ⚉ <name> ` for an agent, ` ☺ <name> ` for a person), colored
    normal, accent (active task), or signal (selected task).

-   BUGFIX [tool]: Failed or Interrupted Request Agent Runs Counted as Success
    The `linter` example definition (and its counterparts in the manual page
    and the `.ase/fleet.yaml` template) now also requires the `exit` success criterion, so a
    crashed or timed-out agent tool no longer removes the `lint` request. Additionally, an
    interrupted processing of a request now counts as success only once it changed the task plan.

-   FEATURE [tool,plugin]: Usage Accounting for Task Assignments
    The new `ase-task-assign` skill (and `ase task assign` command) assigns a task, where assigning
    it to oneself accounts the AI time, tokens, and costs (via *OpenTelemetry*) plus the human time
    until given back, booked onto the usage attachment of the task. Opt-in via `telemetry.enabled`
    and the new `ase setup telemetry activate` command.

-   IMPROVEMENT [tool]: Auto-Detected Plugin Installation Scope
    `ase setup update|uninstall|enable|disable` without `--scope` now auto-detect the scope of the
    existing plugin installation (probing `local`, `project`, and `user` for `ase@ase` in
    `enabledPlugins`, falling back to `user`), while `ase setup install` still defaults to `user`.

-   BUGFIX [tool]: Project directory of GitHub Copilot CLI sessions
    GitHub Copilot CLI runs hooks and MCP server in the plugin directory, so the session-start
    hook now adopts the `cwd` of its event payload into the new session-scoped key
    `project.basedir`, and the MCP bridge answers handshake and tool listing in-process and defers
    the service (and the tool calls) until this key shows up. Other agent tools are unaffected.

-   FEATURE [plugin,tool]: Change Set Snapshot Attachment
    `ase-task-implement` and `ase-task-integrate` now maintain a change set snapshot, a view-only
    unified diff of a `worktree` or `branch:` changeset in the `kind="changeset"` attachment (base
    commit in its `Desc:` key, excluding foreign uncommitted changes), so the change set is viewable
    during qualification. The task boards color diff attachments and mark stale snapshots `(stale)`.

-   FEATURE [tool]: Container Image
    The new `build-container` build target builds and pushes the multi-architecture Alpine-based
    container image `ghcr.io/rse/ase` (via `docker buildx` and `etc/ase.dockerfile`) with Node.js,
    ASE, Git, Bash, and Claude Code CLI with the ASE plugin, running as user `ase:ase` with its home
    directory `/ase` on an external volume for the projects and credentials.

-   FEATURE [tool]: Fully Configurable Agents of Definitions
    Agents are now declarative definitions: a file `.ase/agents/<kind>.{yaml,ts,js}` (or per-user)
    yields its own agent kind, TypeScript/JavaScript ones add hooks along the processing, the new
    `ase agent adhoc` runs one of flat `--<group>-<item>` options, the built-in agents are reusable
    (`builtin:<kind>-<mode>`), and `ase task request` attaches requests. Requires Node.js 22.18.0+.

-   FEATURE [tool]: Individually Managed Agents and Supervised Agent Fleets
    Each agent now runs in its own process (`ase agent <kind> start|status|log|stop`), the new
    `ase agent fleet init|start|status|log|stop` runs the agents and agent relay of `.ase/fleet.yaml`
    under a supervisor restarting exited members with exponential backoff, and `ase agent relay`
    and `ase task store` gained a `log` sub-command, too.

-   FEATURE [plugin]: Perspective-Focused and Grounded Grilling
    `ase-task-grill` gained `--perspective`/`-p` (an exclusive lens like `security`, raising only
    the open points relevant from it) and `--ground`/`-G` (deriving questions and answers from an
    artifact scan and a Web search instead of model knowledge alone), and `ase-code-edit` and
    `ase-spec-edit` the corresponding `--grill-perspective` and `--grill-ground` options.

-   FEATURE [plugin]: Change-Restricted Analyzing and Linting
    The `ase-code-analyze` and `ase-code-lint` skills gained the `--staged` and `--unstaged`
    options, restricting them to the source files with staged resp. unstaged (plus untracked) Git
    changes, or, combined, with any uncommitted changes, optionally narrowed by a source reference.

-   FEATURE [tool,plugin]: Prompt-Driven Task Editing from the Task Board
    Key `E` of both task boards requests the edit of a task by a prompt, marked on its card (`✎`,
    `✎…`, `✎✗`), processed by the new `ase agent editor` via `ase-task-edit` in all lifecycle models
    while keeping all other agents off the task. `ase-task-edit` now saves conditionally, so it
    never overwrites a plan changed meanwhile.

-   IMPROVEMENT [tool]: Foreground Server Start
    The new `-f`/`--foreground` option of `ase service start`, `ase task store start`, and `ase
    agent relay start` runs the server in the current process, logging to the terminal (the service
    without idle timeout), where a running server with deviating options is replaced.

-   FEATURE [tool,plugin]: D2 Diagram Rendering
    The `ase util diagram` command and the `ase_diagram` MCP tool render, with the new `--lang d2`
    option (resp. `lang` field), also *D2* diagram specifications as Unicode/ASCII art or SVG,
    through the WebAssembly build of D2 (`@d2lang/d2`). The default language stays *Mermaid*.

-   FEATURE [tool,plugin]: Task Groups in the Task Board
    The task board (TUI and web) shows the `Group` (epic) of a task. An explicit epic task (whose
    `Id` equals its own `Group`) implicitly comes `After` all other tasks of its group, as now
    documented in the task format.

-   IMPROVEMENT [plugin]: Review Depth and Transparency
    `ase-repo-review` always reports the number of findings suppressed by its severity floor
    (new default `--severity AUTO`), gained `--thorough` for exhaustive reports and `--unstaged`
    for unstaged and untracked changes, and checks the new dimensions `PROPAGATION`, `COVERAGE`,
    and `RESIDUE` for consistently propagated changes, covered edge cases, and leftovers.

-   FEATURE [plugin]: Branch and Commit Review
    `ase-repo-review` (now "Review Changes") reviews with the new `--branch` option a branch
    against its automatically determined base branch and with the new `--commit` option a single
    commit against its first parent, additionally checking the commit messages against the diff.

-   FEATURE [tool]: Live Agent Presence on the Task Board
    The new `ase agent relay` runs a per-user relay server (`project.relay.url`) through which the
    agents pass their live state, logs, and heartbeat to the task boards, shown in a new `agents`
    view (cycled via `v`) and as `⚙ <name>` badges on the cards of the tasks being processed, with
    WebSocket ping/pong keep-alive and limits on projects, agents, and subscribers.

-   IMPROVEMENT [tool,plugin]: Elided Task Attachments
    `ase_task_load` now elides attachment payloads to `[elided: <n> lines]` markers (restored by
    `ase_task_save`), so skills no longer re-emit huge attachments token by token, while
    `attachments: "full"` and the new `ase_task_attachment` MCP tool provide them where needed.
    Agents keep at most 20 lines per agent message in the processing log of a task.

-   IMPROVEMENT [tool]: Agent Tool Usage Accounting
    The `ase agent` agents log the usage of the headless agent tool after each job as wall time,
    output tokens, and costs in USD, filled with what `claude`, `copilot`, and `codex` report
    (`n/a` otherwise), and pass it to the agent relay, so that the agent cards of the terminal,
    web, and plain-text task boards show the usage per agent in total and by its last job.

-   FEATURE [tool]: Enterprise Lifecycle Agents
    The new `ase agent planner`, `implementer`, `qualifier`, and `integrator` drive the `enterprise`
    lifecycle headless via `ase-task-reboot`, `ase-task-implement`, `ase-repo-review`, resp.
    `ase-task-integrate`, in Git worktrees or a temporary clone (`--repo`), where a task whose
    finishing failed is tagged `failed` and the tasks of a crashed agent are recovered.

-   FEATURE [plugin]: Branch Merging
    The new `ase-repo-merge` skill merges a source branch (including its uncommitted changes) into
    a target branch via merge commit, rebase with fast-forward, or squash commit (`--mode`),
    resolves conflicts semantically, checks the landing, and emits `MERGED`, `CONFLICT`, or `FAILED`.

-   FEATURE [plugin]: Conflict Resolution
    The new `ase-repo-resolve` skill semantically resolves the conflicts of an in-progress merge,
    rebase, cherry-pick, revert, stash apply, or `patch` without losing any change, escalates
    unresolvable hunks (or asks under `--interactive`), continues the operation, and emits
    `RESOLVED`, `PARTIAL`, `NONE`, or `FAILED` (sharing `ase-common-resolve.md` with `ase-repo-merge`).

-   FEATURE [tool,plugin]: Change Set Flow of Tasks
    The task plan key `Branch:` is superseded by `Source:`, `Changeset:`, and `Target:` (`worktree`,
    `branch:<name>`, or `attachment:<name>`, defaulting to `project.task.default.*`), where
    `ase-task-implement` creates the change set and the new `ase-task-integrate` delivers it.

-   FEATURE [tool]: GitHub Issues task store
    The new built-in storage plugin `github` persists task plans as GitHub issues (via `ase task
    store start --module github` or `project.task.store.url` `github:<owner>/<repo>`), mapping
    status, tags, assignee, phase, group, dependencies, and attachments onto issue state, labels,
    milestones, parent and blocking issues, and comments, and watching GitHub-side changes.

-   REFACTOR [plugin,pages]: New `ase-repo-*` skill family
    Rename the Git repository related skills `ase-meta-review`, `ase-meta-diff`,
    `ase-meta-changelog`, `ase-meta-commit`, and `ase-code-dissect` to `ase-repo-review`,
    `ase-repo-diff`, `ase-repo-changelog`, `ase-repo-commit`, and `ase-repo-dissect`, and the
    `ase-meta-review` sub-agent to `ase-repo-review`.

-   REFACTOR [plugin,tool,pages]: Replace `ase-task-preflight` by `ase-task-implement --draft`
    The `ase-task-preflight` skill is dropped in favor of the new `--draft` option of
    `ase-task-implement` (and `ase-task-integrate`), persisting the change set as `kind="draft"`
    attachment (legacy `kind="preflight"` ones are migrated on load), and the `PREFLIGHT`
    next-step token is renamed to `DRAFT`.

-   FEATURE [tool,plugin]: Task id schemes
    The new `project.task.idscheme` (`ase task idscheme`) selects the scheme of new task ids:
    `slug[:<words>]` (default), `seq[:<template>]` (e.g. `FOO-%03d`), or `any`, where the new
    `ase task newid` (`ase_task_newid`) allocates the next free id atomically and a create-only
    save (`--create`) never overwrites a concurrently created task.

-   FEATURE [tool]: TUI and Web Task Board
    The new `ase task board` shows all task plans live as cards in the lanes of the lifecycle model,
    as interactive terminal board (plan dialog, `$EDITOR` editing, dependency graph, task moves), as
    web board served by the ASE service (`--web`), or as plain text (`--text`).

-   FEATURE [tool]: Task Board task creation and deletion
    The terminal and web task board create a new task via `N` (lanes and graph view) by editing a
    pre-filled task plan (all frontmatter keys, a free placeholder id, the initial state, and the
    section template), stored under the id of its `Id:` line, but never over an existing task.
    They delete the selected task via `D` (lanes, graph, and task view) after a confirmation.

-   FEATURE [tool]: Task Board task transfer
    The terminal and web task board transfer the selected task via `T` (lanes, graph, and task
    view) through a centered popup listing all lane states, where only the states reachable in the
    lifecycle model are selectable via the cursor keys, `RETURN` moves, and `ESC` cancels.

-   FEATURE [tool]: Task Board filter
    Both task boards got a `filter:` header field (focused via `/`), fuzzy matching its keywords
    against task id and title (spaces AND, commas OR), where the graph view additionally shows the
    direct predecessors and successors of the matching tasks dimmed.

-   FEATURE [tool]: Web Task Board task plan editing
    The task dialog of the web task board edits the plan via `e` or `✎` in a CodeMirror 6 Markdown
    editor (`board.web.editor.keymap`: `default`, `vim`, or `emacs`), saved conditionally via `ETag`
    and `If-Match` of the task store REST API, where a conflicting save offers overwrite or
    discard and an unsaved text is kept as a browser draft.

-   FEATURE [tool]: Web Task Board keyboard navigation
    The web task board got the keyboard navigation of the terminal board: a selection moved via
    cursor keys, `PgUp`/`PgDn`, and `Tab`, `RETURN` to view a task, `m`/`c` to minimize a lane or
    collapse a group, and `SPACE` to pick up and drop a task onto another lane.

-   IMPROVEMENT [plugin]: Batch grilling in `ase-task-grill`
    `ase-task-grill` now grills like `ase-code-edit --grill`: all questions of a round in one table,
    answered by one combined reply with `nX` short responses (unaddressed questions accept their `⚑`
    answer), saving the plan each round, with the round procedure shared via `ase-common-grill.md`.

-   FEATURE [plugin]: Clickable grilling table
    In the latest grilling table redrawn by the function hooks module `ase-mods.ts`, questions and
    answer alternatives reveal clickable buttons on hover, inserting the question number `n` resp.
    the short response `nX` into the prompt (replacing a previous one of the same question).
    Needs `CLAUDE_CODE_ENABLE_FUNCTION_HOOKS=1`.

-   REFACTOR [tool]: Utility command group
    The utility commands `ase meta`, `ase compat`, `ase diagram`, `ase worktree`, `ase mint`, and
    `ase metric` moved below the new top-level command `ase util` (e.g. `ase util meta`), so
    skills generated by `ase-meta-workflow` now load meta files via `ase util meta` and are allowed
    `Bash(ase util meta *)`. This is an incompatible change for existing user skills.

-   FEATURE [tool]: Service log viewing
    The new `ase service log` sub-command shows the `.ase/service.log` of the background service,
    optionally limited to its last lines (`-n`/`--lines`) and optionally followed in the style of
    `tail -f` (`-f`/`--follow`, based on the NPM package `tail`).

-   FEATURE [tool]: Task store server with REST API and storage plugins
    The new `ase task store` server serves the task plans of all registered projects through the
    REST API of `docs/task-api.md` (bearer token, CORS, WebSocket events, optional HTTPS) and
    persists them through a storage plugin (built-in `ase` or NPM package `ase-task-store-<name>`),
    with per-project serialization, cross-process locking, and atomic writes.

-   FEATURE [tool]: Configurable task store
    The new `project.task.store.url` selects the task plan location: `ase:<path>` (default
    `ase:./.ase/task`) in-process, or `ase[s]://<addr>:<port>[/<token>]` on a remote server (with
    token and TLS via `project.task.store.{token,crt,key}`, and lifecycle changes via the new `ase
    task lifecycle`). `project.artifact.task.{basedir,files}` were removed and migrated in place.

-   FEATURE [tool]: Task view command and task listing titles
    The new `ase task view <id>` shows a task plan in `$PAGER` (default `more`) when on a terminal,
    `$PAGER` and `$EDITOR` are run through the shell (supporting `less -R`), `ase task edit` works
    on a temporary file, and `ase task list -v`/`ase_task_list` also report the task title.

-   FEATURE [plugin]: Section-focused task plan grilling
    The new `--focus`/`-f` option of `ase-task-grill` grills only the given plan sections
    (`SPEC`, `DES`, `VER`) in the given order, the `Tags:` key records each as a `grilled:<section>` tag,
    and grilling gained the focus areas `REGRESSION` (`REG`) and `CONFIRMATION` (`CON`).

-   FEATURE [tool]: Configurable task lifecycle model
    The new `project.task.lifecycle` configuration selects the `solo` (default), `team`, or
    `enterprise` lifecycle model (superseding `simple`/`complex` of 1.0), exported as
    `<ase-project-task-lifecycle/>`, `ASE_PROJECT_TASK_LIFECYCLE`, and statusline placeholder `%L`.

-   FEATURE [plugin]: Reworked task plan format
    Task plans now carry the frontmatter keys `Type`, `Assignee`, `Group`, `Phase`, `After`, `Tags`,
    and `Branch`, sections with `DOM`/`IFC`, `ARC`/`IMP`, `REG`/`CON` bullet-points in checkbox
    states, and backmatter attachments (e.g. the implementation draft).

-   FEATURE [plugin]: Timestamped task plan attachments and stale implementation drafts
    Attachments carry `Created`/`Modified` keys, the frontmatter `Modified` key tracks body changes
    only, and a draft whose `Modified` falls behind the frontmatter is *stale*: `ase-task-edit`
    and `ase-task-view` warn about it, while `ase-task-implement` stops with an error.

-   FEATURE [plugin]: Branch-driven task implementation
    `ase-task-implement` honors the `Branch:` frontmatter key by switching
    the working copy in place (guarded against uncommitted changes) or, with `--worktree`, inside
    `.ase/worktree/<id>`. `ase-code-edit` and `ase-spec-edit` gained the counterpart `--branch`.

-   FEATURE [plugin,tool]: Task plan status get/set
    The new `ase-task-status` skill, `ase task status` CLI sub-command, and `ase_task_status` MCP
    tool report or set the `Status:` key of a task plan, validated against the lifecycle model.
    `ase task save` and `ase_task_save` now also reject unknown or unreachable states.

-   FEATURE [tool]: Lifecycle-aware `ase task list` with `finished` sentinel
    The `--include`/`--exclude` states are validated against the lifecycle model, the new
    `finished` sentinel expands to its finished states, the default is now `--exclude finished`,
    and a plan with an unknown `Status:` is kept in the listing (with a warning).

-   FEATURE [plugin]: Checkbox-state aware grilling and implementation
    `ase-task-grill` marks unanswered bullet-points as `[?]`, resets them to `[ ]` once answered,
    and re-asks only those of an already grilled section. `ase-task-grill` and
    `ase-task-implement` skip `[-]` (cancelled) and `[>]` (deferred) bullet-points entirely.

-   FEATURE [plugin]: Severity-bounded grilling with maximum round count
    The grilling round count (`--grill-rounds`, `--rounds`) is now a maximum: the new
    `--grill-until`/`--until` option (`MUST`, `SHOULD`, `MAY`) stops the grilling early once all open
    points of that severity are clear, and every open point is additionally rated by an impact
    (`HIGH`, `MEDIUM`, `LOW`) deciding which points are raised and their order.

-   IMPROVEMENT [plugin]: Regression and confirmation grilling in `ase-spec-edit`
    The grilling of `ase-spec-edit` now also raises `REGRESSION` (`REG`) and `CONFIRMATION`
    (`CON`) focus area questions, aligned with `ase-code-edit`.

-   IMPROVEMENT [plugin]: Shorter grilling ids and short responses in `ase-code-edit`/`ase-spec-edit`
    The grilling questions are now numbered `1`, `2`, etc. (instead of `Q1`, `Q2`, etc.) and their
    answer alternatives lettered `A`, `B`, etc. (instead of `A1`, `A2`, etc.), and the combined reply
    recognizes short responses matching `\d+[a-zA-Z]` (like `1A 2c`, instead of `Qn:An`) for
    cherry-picking answers, freely mixed with keyword text.

-   IMPROVEMENT [tool]: Per-OS user state directory instead of `~/.ase`
    The per-user state moved from `~/.ase` (which can be removed) to the per-OS state directory
    (`~/Library/Application Support/ase`, `%LOCALAPPDATA%\ase`, resp. `$XDG_STATE_HOME/ase`), and
    a `.ase` directory in the home directory no longer makes it a project root.

-   IMPROVEMENT [tool]: Lazy loading of the CLI command modules
    The `ase` CLI now imports only the modules of the actually addressed command (determined by
    scanning the command line), so a plain `ase -V` loads 15 instead of 2337 modules and the startup
    overhead of about three seconds is gone.

-   BUGFIX [tool]: Complete help output on pipes
    The help and version output of Commander (e.g. `ase agent implementer --help | less`)
    is now flushed before the process exits, so it is no longer truncated on pipes.

-   BUGFIX [plugin]: Task plan kind `SPECIFYING` honored
    `ase-task-implement` now recognizes the `Kind: SPECIFYING`
    frontmatter key of a task plan and internalize the SPECIFYING TENETS, and also infer
    `SPECIFYING` for a plan which predominantly revises the specification (`ase-common-code.md`).

-   BUGFIX [tool]: Object-shaped hook tool arguments
    The pre-tool-use hook now derives the tool arguments from the *received* value shape
    instead of a per-tool declaration, so the object-shaped `toolArgs` of the GitHub Copilot
    CLI is parsed again and its `bash`, `Skill`, `Read`, and `Edit` auto-approvals work.

-   BUGFIX [infr]: Windows-portable plugin `build` target
    Replaced the Unix-only `build` task body of `plugin/etc/stx.conf` (`ls`, `grep`, `sed`, a
    `for`/`$(...)` subshell) with an embedded Node.js script (`{js}`, as already used by
    `lint-types`), so generating `skills/ase-help-intent/data.md` and
    `meta/ase-format-specbook.{md,yaml}` also works on Windows.

1.0.7 (2026-09-17)
------------------

-   BUGFIX [tool]: Object-shaped hook tool arguments
    The pre-tool-use hook now derives the tool arguments from the *received* value shape
    instead of a per-tool declaration, so the object-shaped `toolArgs` of the GitHub Copilot
    CLI is parsed again and its `bash`, `Skill`, `Read`, and `Edit` auto-approvals work.

1.0.6 (2026-09-14)
------------------

-   FEATURE [plugin]: Output style for Claude Code
    Added the Claude Code output style `ase-terse` in `plugin/output-styles/ase-terse.md`,
    which makes the agent respond tersely, lead with the result, execute tools
    silently, and end without a closing recap, while keeping the built-in coding
    instructions and the ASE persona communication style in effect.

-   FEATURE [tool]: Output style integration for all agent tools
    Under Claude Code CLI, `ase setup install` and `ase setup update` now select the plugin output
    style `ase:ase-terse` via `outputStyle` in `settings.json`, `ase setup uninstall` deselects it,
    and `ase setup status` reports it. Under GitHub Copilot CLI and OpenAI Codex CLI, the
    session-start hook injects the identical style instructions into the session context.

-   UPDATE [infr]: NPM dependencies
    Updated NPM dependencies: SpecBook 1.2.13, etc.

1.0.5 (2026-09-13)
------------------

-   FEATURE [tool]: Multiple SpecBook schema configurations
    The `project.artifact.spec.schema` configuration is now a whitespace-separated
    list of SpecBook YAML schema configuration files, merged in the given order,
    where the entry `std` names the standard schema bundled with the ASE plugin
    and every other entry is a file path relative to the project root.

-   IMPROVEMENT [docs]: Simple and complex task lifecycle models
    Reworked `docs/task-states.md` into the two task lifecycle models `simple`
    (Planning and Implementation phases) and `complex`, each with its state
    machine, states, and transitions, and redrew the task state diagram.

-   BUGFIX [tool]: Terminal-width aware CLI tables
    The tables of `ase config list`, `ase setup status`, and `ase setup mcp list`
    no longer exceed the terminal width, as their columns are now shrunk to the
    available width and their over-wide cells are wrapped over multiple lines.

-   BUGFIX [tool]: Consistent Git exclude handling of the two artifact resolvers
    The artifact resolver now also honors the global excludes file and `info/exclude`, and
    `ase spec` now honors the Git exclude rules at all, so both resolvers see the same files.

-   UPDATE [infr]: NPM dependencies
    Updated NPM dependencies: SpecBook 1.2.10, STX 1.1.7, Lucide Astro 1.44.0, etc

-   CLEANUP [infr]: Linting and Git ignore configuration
    Disabled the `blanks-around-headings` rule in `plugin/etc/markdownlint.yaml`
    and narrowed the `docs/.gitignore` entry to the generated `spec/index.*` files.

1.0.4 (2026-09-10)
------------------

-   BUGFIX [infr]: Dropped unnecessary files in NPM distribution
    The `plugin/node_modules` was accidentally included in the NPM distribution
    archive of ASE and this way blew it up dramatically.

1.0.3 (2026-09-10)
------------------

-   FEATURE [plugin]: Reconciliation operations and dry run
    Added the `--operation` option to the `ase-sync-reconcile` skill, which restricts the
    target-side changes to a subset of `add`, `update`, and `remove` (default: `all`), and the
    `--dry` option, which shows the intended changes as a unified diff without modifying any
    target artifact.

-   UPDATE [infr]: NPM dependencies
    Updated NPM dependencies: SpecBook 1.2.9

1.0.2 (2026-09-10)
------------------

-   FEATURE [docs]: Two more skills in the typing demo
    Added the `ase-docs-shorten` and `ase-meta-proximity` showcases to the
    command list of `Widget-Typing-Demo.astro`.

-   IMPROVEMENT [docs]: Typing demo command titles
    Shortened and unified the command titles of `Widget-Typing-Demo.astro`
    into terse, verb-first phrasings.

-   BUGFIX [infr]: Generated plugin files missing from the NPM package
    Removed the copied `plugin/.gitignore` in the `build-plugin` target of
    `tool/etc/stx.conf`, as NPM otherwise silently drops the generated plugin
    files it names from the published tarball.

-   UPDATE [docs]: Workflow diagram
    Updated the `workflow` diagram in `docs/` and the website assets.

-   UPDATE [infr]: NPM dependencies
    Updated NPM dependencies in `tools/`.

1.0.1 (2026-09-08)
------------------

-   FEATURE [plugin]: Specification know-how activation
    Added the `ase-spec-activate` skill, which activates the *SpecBook*
    know-how in the current session.

-   FEATURE [docs]: Specification workflows on the website
    Added the new "Specification Workflows" part to the "Workflows" page. The
    former "Development Workflows" part was renamed to "Coding Workflows", and
    the "Workflows" pull-down of `nav.ts` now lists all three parts.

-   IMPROVEMENT [docs]: Use cases cover all 52 skills
    Extended the use cases of `pages/src/data/usecases.ts` so that every one
    of the 52 *ASE* skills occurs at least once in the running examples on
    the website.

-   IMPROVEMENT [docs]: Philosophy wording on the website
    Reworded the lead of the "Philosophy" section from the "sweet-spot" levels
    to the distinct *modi operandi* of the Agentic AI Level model, stressing
    that the engineer stays in the driver's seat and picks the *modus
    operandi* per task, and adjusted its annotation accordingly.

-   IMPROVEMENT [docs]: Testimonial rendering on the website
    Typeset the testimonials of `Section-Testimonials.astro` as classic pull
    quotes with a single oversized opening quotation mark.

-   IMPROVEMENT [docs]: Productivity comparison arrow
    Drew a white progression arrow across the three tool columns of the
    "Productivity" comparison table in `Section-Productivity.astro`, pointing
    to the most boosted column.

-   IMPROVEMENT [docs]: Vertical spacing of the workflow parts
    Widened the top margin of the "Coding Workflows" header in
    `Section-Workflows.astro` to separate the workflow parts more clearly.

-   BUGFIX [docs]: Pull-down menu double-activation
    Fixed the header navigation of `Section-Header.astro` so that above the
    `lg` breakpoint, where hover or focus already opens the pull-down panel, a
    click no longer toggles `data-open` and hence no longer keeps a panel open.

-   UPDATE [docs]: Agentic AI Levels diagram
    Updated the `agentic-levels` diagram in `docs/` and the website assets.

-   UPDATE [infr]: Dependencies
    Upgraded the dependencies of `pages/`, `plugin/`, and `tool/`, especially
    *Astro*, *marked*, *typescript-eslint*, and *eslint-markdown*.

-   CLEANUP [docs]: Website component comments
    Trimmed the overlong header comments of `Feature-External-Links.astro`,
    `Feature-Progress.astro`, and `Section-Philosophy.astro`.

-   CLEANUP [code]: Specification activation skill
    Tightened the wording of the `ase-spec-activate` skill and its manual
    page.

1.0.0 (2026-09-07)
------------------

-   BUGFIX [infr]: Release procedure of "npm start publish"
    Fixed the `-i` option matching of the `publish` target in `etc/stx.conf`,
    which previously matched `-b*` and hence never picked up the requested
    version bump, and fixed the *StdVer* usage in `etc/version.mts`

-   UPDATE [infr]: NPM dependencies
    Upgraded `stdver` to 0.9.17.

0.9.69 (2026-09-07)
-------------------

-   FEATURE [docs]: Use-case pages on the website
    Added the "Use Cases" part of the website: `pages/src/data/usecases.ts` carries eleven use
    cases, each walking one running example step by step through the *ASE* skills, rendered by
    `Section-Usecase.astro` via the dynamic route `pages/src/pages/usecases/[usecase].astro` and
    replacing the former "Technology Stack" and "Crafting Feature" prototype pages.

-   FEATURE [docs]: Pull-down menus in the website navigation
    Turned the flat header navigation into groups with pull-down menus (`pages/src/data/nav.ts`,
    `Widget-Nav-Entry.astro`), folded the "Philosophy", "Architecture", and "Compatibility" pages
    into the "Design" and "Setup" pages, added the "Project" group with the new "Sibling Projects"
    page, and made the "Author" page a group of its own.

-   IMPROVEMENT [docs]: Install call-to-action in the website footer
    Added a stacked "block" variant to `Widget-Sticky-CTA.astro` and placed it
    into `Section-Footer.astro`, so the install call survives the dismissal
    of the sticky bar, and reworded the "Design" page headers to "Our Design
    Assumptions" and "Our Design Decisions".

-   BUGFIX [code]: SpecBook log information no longer lost
    Mapped the SpecBook verbosity level `none` in `ase-spec.ts` onto the info
    log instead of dropping it, so the environment notices and the lifecycle
    and failure reports of the long-running `watch` and `preview` loops no
    longer leave a broken observation unreported.

-   UPDATE [infr]: NPM dependencies
    Upgraded `@rse/specbook` to 1.2.8, `@types/node` to 26.5.0, and
    `@lucide/astro` to 1.42.0, and excluded `typescript` from the automatic
    `upd` dependency updating in `tool/package.json` and `plugin/package.json`.

0.9.68 (2026-09-06)
-------------------

-   REFACTOR [docs]: Website navigation turned into distinct pages
    Turned every navigation bar entry of the website into its own *Astro* page route under
    `pages/src/pages/`, driven by the new single source of truth `pages/src/data/nav.ts`, and
    replaced the single-page scroll-spy with per-page navigation plus the new
    `Feature-Scroll-Reveal.astro`, so the site no longer is one long scrolling page.

0.9.67 (2026-09-06)
-------------------

-   FEATURE [code]: Registration status reporting
    Added the `ase setup status` command (`ase-setup.ts`), which reports across *all* scopes the
    registration of the *ASE* plugin, of every MCP server, and of the `statusLine` entries, so an
    unintentionally leaked registration becomes visible without probing `claude mcp get` per
    server by hand.

-   FEATURE [docs]: Sibling projects on the website
    Added a new "See Also the Sibling Projects" section to `Section-Thanks.astro`, listing
    *SpecBook*, *MCP-to-OpenAI*, *MCP-to-Harness*, *claudeX*, and *Bash-Authorize* together with
    their relation to *ASE*, so the ecosystem around *ASE* becomes visible on the website.

-   IMPROVEMENT [docs]: Split article work-steps in the comparison table
    Split the "Writing Articles" row of `pages/src/data/comparison.ts` into "Writing Articles"
    (brainstorming, challenging, and strengthening) and "Correcting Articles" (shortening,
    refining, and proofreading), and switched the "Crafting Code" row over to `/ase-code-edit`
    and `/ase-code-craft`, so each row again covers exactly one work-step.

-   UPDATE [docs]: SpecBook project domain
    Switched the *SpecBook* references in `README.md` and on the website from the
    GitHub repository URL over to the `specbook.tools` domain and re-sorted the
    "See Also" list accordingly.

-   BUGFIX [docs]: Missing space in the comparison table
    Added the missing space between two concatenated string fragments of the
    "Specification First" row in `pages/src/data/comparison.ts`.

0.9.66 (2026-09-06)
-------------------

-   FEATURE [code]: Boxing transparency in the statusline
    Added the `%B` placeholder to `ase statusline`, rendering the project boxing transparency
    (`white`, `grey`, `black`) from the *ASE* configuration (with `ASE_PROJECT_BOXING` fallback),
    and added it to the default statusline format, so the boxing is permanently observable.

-   FEATURE [code]: Text length metrics
    Added the `ase_text_metric` MCP tool and the `ase metric` CLI command, measuring the `words`,
    `lines`, `chars`, and `bytes` of a `file` or a literal `text`, and switched the skills
    `ase-docs-shorten`, `ase-meta-workflow`, and `ase-task-condense` over to it, so text lengths
    are measured instead of estimated.

-   FEATURE [docs]: Document shortening skill
    Added the `ase-docs-shorten` skill and its sub-agent for reducing a document to a target
    length (`--chars <N>` or `--words <N>`) through a three-stage cascade -- tighten sentences,
    drop low-value content, compress the remaining content -- entering each stage only while the
    target is still not met, with every change reviewed as a unified diff.

-   FEATURE [docs]: Document refinement skill
    Added the `ase-docs-refine` skill and its sub-agent for a light rewriting of awkward or
    unclear sentences -- restructuring, replacing nominal constructions with verbs, making
    enumerations parallel, cutting filler, fixing transitions, and adjusting voice -- while
    content, numbers, and technical terms stay exactly as they are.

-   FEATURE [code]: Identifier and name minting
    Added the `ase-meta-mint` skill for minting identifiers and names out of a
    free-text hint, backed by the new `ase mint` CLI command and `ase_mint` MCP tool
    in `tool/src/ase-mint.ts`, which derive UUIDs via `pure-uuid` (V5/V4) and SHA-1
    digests via `node:crypto`.

-   FEATURE [docs]: Getting Started section on the website
    Added a "Getting Started" part to `Section-Usage.astro`, guiding new users from
    installation to their first skill invocation.

-   FEATURE [docs]: Icons across the website sections
    Introduced `@lucide/astro` icons in the architecture, day, design, fit, usage,
    workflows, and video-row components plus the `fit.ts`, `highlights.ts`, and
    `methods.ts` data.

-   REFACTOR [docs]: Consistent component file naming
    Renamed all `pages/src/components/*.astro` files into the `Section-`, `Widget-`,
    `Feature-`, and `Modal-` prefix scheme (including `Section-Hero` to `Section-Title`).

-   REFACTOR [docs]: Split website sections into own components
    Factored the philosophy part out of `Section-Usage.astro` into `Section-Philosophy.astro`
    and the contributors/sponsors part out of `Section-Author.astro` into `Section-Thanks.astro`.

-   FEATURE [docs]: Add Capitalization and Word-Break corrections
    Improved `ase-docs-proofread` skill by adding Capitalization and Word-Break correction types.

0.9.65 (2026-08-28)
-------------------

-   FEATURE [code]: Additional tenets and commandments
    Added the "Factual Locality" crafting/refactoring tenet, the "Cause before Symptom"
    resolving tenet, and the "Check first, then worry" and "Comprehension before acting"
    commandments to `ase-tenets.md` and `ase-constitution.md`.

-   IMPROVEMENT [docs]: Quick Mode as a distinct operation mode
    Documented the *Quick Mode* as the fourth *ASE* operation mode on the website, with
    its plain and its `--grill --verify` variant, plus an `ase-code-edit` post-adjustment
    moment in the day sample (`Section-Usage.astro`, `Section-Workflows.astro`, `Section-Day.astro`).

-   IMPROVEMENT [docs]: Refreshed operation modes diagram
    Regenerated `operation-modes.svg`/`.pdf`/`.xlsx` and the website asset copy to cover
    the *Quick Mode*.

-   IMPROVEMENT [docs]: Refreshed website and README references
    Directed readers to the built-in methodology table (`Section-Design.astro`), reduced the
    reconciliation example to `--source SPEC`, and listed *SpecBook* in the README "See Also" section.

0.9.64 (2026-08-27)
-------------------

-   FEATURE [code]: SpecBook environment notices
    Route the SpecBook `notice` messages to the `warning` log and collect them into the new
    `notices` output field of `ase_specbook_export`, which `ase-sync-export` reports verbatim.

-   IMPROVEMENT [code, docs]: Scenario-based intent matching
    Added a `SCENARIOS` section ("You want ...") to the manual page of every skill and let
    `ase-help-intent` propose all adequately fitting commands, ranked best-fitting first.

-   IMPROVEMENT [docs]: PDF export prerequisite
    Document the Chromium-class browser the `pdf` export needs, and the one-time
    `npx playwright install chromium` remedy, in `README.md`, `usage-tool.md`, and the skill help.

-   IMPROVEMENT [docs]: Refreshed website content
    Switched the "Quick & Dirty" workflow to `ase-code-edit`, reworded the typing demo, and added a
    "Specification First" comparison row (`Section-Workflows.astro`, `Typing-Demo.astro`, `comparison.ts`).

0.9.63 (2026-08-26)
-------------------

-   FEATURE [code, docs]: Specification editing skill
    Added the `ase-spec-edit` skill, the specification-level counterpart of `ase-code-edit`,
    editing `SPEC` artifacts plan-lessly from a query and validating them under `--verify`.

-   FEATURE [code]: Specifying tenets
    Added the SPECIFYING TENETS: intent over realization, statement with rationale, verifiability,
    single source of truth, atomic statements, schema conformance, and referential integrity.

-   FEATURE [code, docs]: SpecBook as the SPEC format
    Integrated *SpecBook* as the specification format, so the `SPEC` artifact kind now covers both
    requirements and architecture, governed by a build-time generated schema configuration.

-   FEATURE [code, docs]: Spec lint and export commands
    Added the `ase spec lint` and `ase spec export` CLI commands plus their `ase_specbook_*` MCP
    tools, mapping onto the SpecBook API and locating the specification via configuration keys.

-   FEATURE [code, docs]: SpecBook-based export
    Re-based `ase-sync-export` onto the SpecBook export, rendering the whole specification into
    `[<format>:]<file>` outputs after a successful lint, defaulting to `index.html`.

-   IMPROVEMENT [code]: SPEC artifact validation
    Validate generated or updated `SPEC` artifacts via `ase_specbook_lint` and fix the diagnostics
    in at most three rounds, surfacing any leftovers (`ase-sync-import`, `ase-sync-reconcile`).

-   IMPROVEMENT [code]: Artifact base directory accessor
    Exposed the absolute artifact base directory via `Artifact.basedir()` and let `writeStdout()`
    accept buffers (`ase-artifact.ts`, `ase-stdio.ts`).

-   IMPROVEMENT [docs]: More readable ChangeLog format
    Reformatted all `CHANGELOG.md` entries into a short title line plus an indented, line-wrapped
    description, instead of a single long paragraph per entry.

-   BUGFIX [code]: Round-local grilling question numbering
    Restart the grilling question ids `Qn` at `1` in every round and the answer ids `An` at `1` for
    every question, so question and answer counts stay correct (`ase-code-edit`, `ase-task-grill`).

-   UPDATE [docs]: Refreshed workflow diagram
    Updated the workflow diagram sources and renderings
    (`docs/workflow.graffle`, `docs/workflow.pdf`, `docs/workflow.svg`, `pages/public/assets/workflow.svg`).

-   UPDATE [docs, infr]: Upgraded dependencies
    Upgraded the dependency versions of the `plugin`, `tool`, and `pages` deliverables
    (`plugin/package.json`, `tool/package.json`, `pages/package.json`).

-   REFACTOR [code, docs]: New SPEC artifact defaults
    Changed the `project.artifact.spec` defaults to `docs/specbook` and `*.{md,txt,svg,png,jpg}`
    (`ase-config.ts`, `configuration.md`).

-   REFACTOR [code, docs, infr]: Removed the ARCH artifact kind
    Removed the `ARCH` artifact kind, its configuration, the hand-written `ase-format-arch.md`, and
    all `ARCH` references, and reduced `ase-format-meta.md` to the artifact-set overview.

0.9.62 (2026-08-25)
-------------------

-   FEATURE [code, docs]: Grilling moved to task-grill
    Took over the grilling aspects of `ase-code-edit --grill` into the `ase-task-grill` skill.

-   FEATURE [code]: Documentation lint aspect
    Added the lint aspect `A21 - DOCUMENTATION`, checking for missing, excessive, restating, and
    drifted code documentation (`ase-code-lint`).

-   IMPROVEMENT [code]: Condensed grilling table
    Condensed the grilling question table into a two-column `QUESTION`/`ANSWERS` layout with
    `Qn`-prefixed questions, short focus ids, a `⚑` state marker, and a trailing legend.

-   IMPROVEMENT [code]: Structured grilling round
    Structured the grilling round into the explicit sub-steps INITIALIZE TODO, DETERMINE QUESTIONS,
    DETERMINE CONTEXT, SORT QUESTIONS, and DETERMINE ANSWERS (`ase-code-edit`, `ase-task-grill`).

-   IMPROVEMENT [code]: Answer references in grilling
    Accept `Qn:An` references in addition to keywords as the combined grilling answer
    (`ase-code-edit`, `ase-task-grill`).

-   IMPROVEMENT [code]: Issue id in argument hint
    Mention the accepted `<issue-id>` alternative in the argument hint (`ase-code-edit`).

-   BUGFIX [code]: Doubled question label
    No longer render the question label twice by splitting the first custom dialog line into the box
    subtitle label and a description without it (`ase-dialog.md`).

-   CLEANUP [code]: Documentation aspect wording
    Streamlined the wording and severity guidance of the `A21 - DOCUMENTATION` lint aspect
    (`ase-code-lint`).

-   REFACTOR [code]: Shared grilling meta file
    Factored the shared grilling understanding (goal, focus areas, indicators) into the new
    `ase-common-grill.md`.

0.9.61 (2026-08-23)
-------------------

-   FEATURE [code, docs]: Bare issue id as argument
    Accept a bare analyzer issue id like `P1`, `T1`, or `<prefix>-P1` as the lone argument of
    `ase-code-edit`.

-   IMPROVEMENT [code]: Compacted grilling table
    Compacted the grilling question table into a centered `#`/`FOCUS ▶ TOPIC`/`QUESTION`/`ANSWERS`
    layout with `Q<n>`-labeled rows and `A<n>`-labeled answer alternatives (`ase-code-edit`).

-   IMPROVEMENT [code]: Bounded grilling cell content
    Bounded the grilling questions and answers in length and demanded escaped pipes and balanced
    backticks, as an overflowing cell silently degrades the table into plain text (`ase-code-edit`).

-   IMPROVEMENT [code]: Leaner EDIT TODO output
    Render the EDIT TODO output with just a header and footer instead of a full box, with WHAT and
    HOW separated by a blank line (`ase-code-edit`).

0.9.60 (2026-08-23)
-------------------

-   FEATURE [code, docs]: Code editing skill
    Added the `ase-code-edit` skill, a plan-less fusion of `ase-code-{craft,refactor,resolve}`,
    `ase-task-grill`, and `ase-task-implement`, with batch grilling as the sole grilling mode.

-   FEATURE [code, docs]: Interactive crafting
    Added an `--interactive`/`-i` option to `ase-code-craft` which implies `--direct`/`-D` and asks
    for the next change via a `DONE`-or-free-text dialog, applying each one in place.

-   IMPROVEMENT [code]: Single task plan update path
    Make `ase_task_save` the only way to update task plans, across all task-touching skills
    (`ase-common-task.md`, `ase-code-*`, `ase-sync-*`, `ase-task-*`).

-   IMPROVEMENT [code]: Authoritative preflight draft
    Treat the preflight draft of a task plan as authoritative -- take it over 1:1 when still fresh
    and remove it once stale (`ase-task-edit`, `ase-task-implement`, `ase-task-preflight`).

-   IMPROVEMENT [code]: Orphaned session directories
    Garbage collect orphaned session directories left behind by died agents (`ase-hook.ts`).

-   IMPROVEMENT [code]: Faster skill status lines
    No longer count and report the number of words of task plans in the skill status lines, to speed
    up processing.

-   IMPROVEMENT [docs, infr]: Regenerated project overview
    Regenerated the project overview from the current implementation artifacts (`AGENTS.md`,
    `README.md`).

-   UPDATE [code, infr]: Dependency upgrade
    Upgraded NPM dependencies and adapted the ESLint configuration and sources to them
    (`package.json`, `eslint.mjs`, `tool/src`).

0.9.59 (2026-08-08)
-------------------

-   FEATURE [code]: Worktree path discovery
    Introduce `ase_worktree_path` for a safe way to discover a worktree path (`ase-worktree.ts`,
    `ase-service.ts`, `ase.ts`, `ase-code-dissect`, `ase-task-implement`).

-   IMPROVEMENT [code]: Arbitrary wait durations
    Support arbitrary `<sleep>` and `<await>` durations by chunking them into consecutive 60 second
    `ase_sleep` calls (`ase-control.md`).

-   IMPROVEMENT [infr]: Ignore package lock files
    Ignore `package-lock.json` files (`.gitignore`).

-   BUGFIX [code]: Sleep duration cap
    Cap the `ase_sleep` duration at 120 seconds (default 60), as Claude Code rejects longer MCP
    calls (`ase-sleep.ts`).

-   BUGFIX [code]: Diff context lines
    Resurrect the unified diff context lines by re-deriving them from the actual file content
    instead of trusting the sub-agent supplied ones (`ase-code-lint`, `ase-docs-proofread`).

0.9.58 (2026-08-06)
-------------------

-   FEATURE [code]: Worktree path discovery
    Introduce `ase_worktree_path` for a safe way to discover a worktree path.

-   FEATURE [code]: Sleep and await constructs
    Added the `<sleep>` and `<await>` control flow constructs for waiting a given number of seconds
    and for waiting until a condition is met, backed by the new `ase_sleep` MCP tool.

-   FEATURE [code, docs]: Direct crafting and refactoring
    Added a `--direct`/`-D` option for directly crafting a feature or applying a refactoring in
    place, without the approach comparison and task plan ceremony (`ase-code-craft`, `-refactor`).

-   IMPROVEMENT [code]: Concise comments
    Keep comments concise by bounding their length and demanding a compaction of the existing
    wording before an expansion (`ase-constitution.md`).

-   BUGFIX [code]: Direct mode output suppression
    No longer surface a change summary, rationale, or diff after a `--direct`/`-D` run, as the
    `white` project boxing rules overrode the suppression; emit a single status line instead.

0.9.57 (2026-08-06)
-------------------

-   FEATURE [code]: Direct problem resolving
    Added a `--direct`/`-D` option for directly applying a problem fix in place, without the
    approach comparison and task plan ceremony (`ase-code-resolve`).

-   IMPROVEMENT [code]: Immediate skill stop on hand-over
    Stop the current skill immediately once the task hand-over invoked the `Skill` tool
    (`ase-common-code.md`).

-   IMPROVEMENT [code]: Empty query guard
    Guard against an empty query argument instead of silently proceeding (`ase-meta-chat`).

-   IMPROVEMENT [code]: Widened tool sets
    Widen the allowed tool sets to the actually required operations (`ase-meta-changelog`,
    `ase-arch-discover`).

-   IMPROVEMENT [code]: Compact YAML error logging
    Log only the first line of an unparsable YAML error in the pruning report (`ase-config.ts`).

-   BUGFIX [code]: Task id validation on set
    Validate the task id also when setting the active task id of a session, instead of persisting
    arbitrary strings into `agent.task` (`ase-task.ts`).

-   BUGFIX [code, docs]: Explicit user scope honored
    No longer silently retarget an explicit `--scope user` to the project scope inside a project
    context (`ase-config.ts`, `usage-tool.md`, `ase-meta-config`, `ase-help-intent`).

-   BUGFIX [code]: Scope files outside Git
    Resolve the project and task scope files against the project root also outside a Git working
    tree.

-   BUGFIX [code]: Configuration validation loop
    No longer loop forever in the lenient configuration validation if a reported issue path cannot
    be deleted (`ase-config.ts`).

-   BUGFIX [code]: Preserved invalid configuration
    No longer silently erase invalid configuration entries from the target file when writing back a
    leniently read configuration (`ase-config.ts`).

-   BUGFIX [code]: Escaped whitespace in options
    Honor backslash-escaped whitespace outside quotes when tokenizing the raw option input.

-   BUGFIX [code]: Missing prefix option
    Add the missing `--prefix`/`-P` option to the synopsis (`ase-arch-analyze`).

-   BUGFIX [code]: Long backtick run misparse
    No longer misclassify an inline code span delimited by a run of 3+ backticks as a fenced code
    block opener, which inverted the fence state and mangled subsequent code blocks.

-   BUGFIX [code]: Environment variable overrides
    Honor the `ASE_PERSONA_STYLE`, `ASE_GUIDANCE_LEVEL`, and `ASE_PROJECT_BOXING` variables again,
    as the preset values of the built-in `default` scope layer shadowed them (`ase-hook.ts`).

-   BUGFIX [code]: Service probe error escape
    No longer let a non-`ECONNREFUSED` probe error escape the service start flow (`ase-service.ts`).

-   REFACTOR [code]: Shared task hand-over
    Factored the shared task plan hand-over into the `task-next-handoff` definition
    (`ase-common-task.md`, `ase-task-preflight`, `ase-task-reboot`).

-   REFACTOR [code]: Shared artifact instructions
    Moved the artifact blank line and timestamp instructions into the shared meta file
    (`ase-format-meta.md`, `ase-format-arch.md`, `ase-format-spec.md`).

0.9.56 (2026-08-06)
-------------------

-   IMPROVEMENT [code]: Legacy task plan normalization
    Normalize legacy task plans into the Markdown frontmatter shape also in `ase-task-edit`,
    `ase-task-grill`, `ase-task-implement`, `ase-task-preflight`, and `ase-task-reboot`.

-   IMPROVEMENT [code]: Argument and backend guards
    Guard against empty or missing arguments and unavailable backends instead of silently proceeding
    (`ase-meta-brainstorm`, `-diaboli`, `-search`, `-steelman`, `-why`, `-commit`).

-   IMPROVEMENT [code]: Robust interaction loop
    Made the interaction loop and the dialog handling more robust (`ase-help-intent`).

-   IMPROVEMENT [code]: Corrective hints on errors
    Carry a corrective hint on dead-end errors and give final follow-up hints (`ase-task-list`,
    `ase-sync-reconcile`).

-   IMPROVEMENT [code]: Empty repository support
    Support also empty repositories with no `HEAD` and repeat the box title in its footer
    (`ase-meta-diff`).

-   IMPROVEMENT [code]: Precise output expectations
    State the output expectations more precisely (`ase-meta-review`).

-   IMPROVEMENT [code]: Kotlin language detection
    Be more precise on the Kotlin language detection (`ase-arch-discover`).

-   IMPROVEMENT [code]: Dialog cancel outcome
    Be more clear on the `CANCEL` outcome of a dialog (`ase-dialog.md`).

-   IMPROVEMENT [code]: Statusline fallback rendering
    Render `-` as fallback for still unavailable usage statistics in the statusline
    (`ase-statusline.ts`).

-   IMPROVEMENT [docs]: Robust typing demo generator
    Made the process handling of the typing demo generator more robust and ensure the Playwright
    browser is installed (`pages/etc/typing-demo.mjs`, `pages/etc/stx.conf`).

-   BUGFIX [code]: Lazy ASE_TOOL validation
    Validate the `ASE_TOOL` environment variable lazily, so an invalid value no longer breaks
    unrelated `ase` commands (`ase-setup.ts`).

-   BUGFIX [code]: Doubled dialog bar layer
    Strip the second bar layer from the dialog content rendering (`ase-dialog.md`, `ase-skill.md`).

-   BUGFIX [code]: Post-release commit folding
    Fold commits made after a release into a new section instead of the already released one, and
    reference the correct command (`ase-meta-changelog`).

-   BUGFIX [code]: Unused code hint argument
    Really consume and use the code hint argument in all steps (`ase-code-insight`).

-   BUGFIX [code]: EXECUTE result handling
    Honor the `EXECUTE` result correctly (`ase-help-intent`).

-   BUGFIX [code]: Diff handling and tool sets
    Fixed the diff handling and allow all used tools (`ase-code-lint`, `ase-docs-proofread`,
    `ase-meta-commit`).

-   BUGFIX [code]: Mode option validation order
    Validate the `--mode`/`-m` option before the sneak preview (`ase-meta-quorum`).

-   BUGFIX [code]: Frontmatter and fence handling
    Always create a `Modified:` frontmatter key and do not terminate the fenced code block with
    payload (`ase-task-preflight`).

-   BUGFIX [code]: Output order and option
    Use the correct order of outputs and declare the internal option (`ase-task-reboot`).

-   BUGFIX [code]: Task plan state transitions
    Do not contradict the documented task plan state transitions (`ase-task-implement`).

-   BUGFIX [code]: Conditional updated template
    Emit the "updated" template only conditionally (`ase-task-id`).

-   BUGFIX [code]: Missing frontmatter keys
    Add the three omitted frontmatter keys to the sub-task composition mapping (`ase-task-dissect`).

-   BUGFIX [code]: Wrong word count reported
    Report the word count of the kept instead of the discarded variant (`ase-task-condense`).

-   BUGFIX [code]: Task plan read-back
    Read back the task plan also after saving it (`ase-sync-export`).

-   BUGFIX [code]: Doubled diagram code block
    Do not wrap the already fenced diagram into a second code block (`ase-meta-diff`).

-   BUGFIX [code]: OTHER refinement branch
    Normalize also the `OTHER` refinement branch into the minimal form (`ase-docs-proofread`).

-   BUGFIX [code]: Artifact name read-back
    Read back the artifact name, too (`ase-arch-discover`).

-   BUGFIX [code]: Wrong references and counts
    Fixed a wrong step reference, a wrong count, a wrong type, and wrong cross-references
    (`ase-arch-analyze`, `ase-persona.md`, `ase-constitution.md`, `ase-format-spec.md`).

-   BUGFIX [code]: Missing synopsis option
    Add the missing option to the synopsis (`ase-code-analyze`).

-   BUGFIX [code]: Frontmatter indentation
    State the three-space indentation of the frontmatter correctly (`ase-format-task.md`).

-   BUGFIX [docs]: Search and sticky bar handling
    Fixed the unhighlighting of search hits and the sticky install bar handling after dismissal
    (`Modal-Help.astro`, `Progress.astro`, `Sticky-CTA.astro`).

-   UPDATE [code, docs, infr]: Proofreading results incorporated
    Massive incorporation of proofreading results across all documentation, skills, and website
    artifacts.

-   UPDATE [docs]: Regenerated typing demo
    Regenerated the typing demo assets (`pages/public/assets/typing-demo.{gif,mp4}`).

-   UPDATE [docs, infr]: Dependency upgrade
    Upgraded NPM dependencies (`pages/package.json`, `plugin/package.json`, `tool/package.json`).

-   CLEANUP [code]: Dead guards and references
    Removed an unreachable guard, a dead reference, and redundant conditions (`ase-code-lint`,
    `ase-format-arch.md`, `ase-common-task.md`).

-   CLEANUP [code]: Contradicting statements
    Do not contradict other statements (`ase-docs-distill`).

-   CLEANUP [code, docs]: Statusline namings
    Cleaned up the statusline namings (`ase-statusline.ts`, `Section-Setup.astro`).

-   REFACTOR [code]: Shared tenet internalization
    Factored the shared tenet internalization of `ase-code-craft`, `ase-code-refactor`, and
    `ase-code-resolve` into `ase-common-code.md`.

-   REFACTOR [code]: Reused task macros
    Re-use the existing task-related macros and shared descriptions to reduce redundancies
    (`ase-task-condense`, `ase-task-grill`, `ase-task-reboot`).

0.9.55 (2026-08-03)
-------------------

-   FEATURE [code]: Task plan frontmatter
    Converted the `Created:`, `Modified:`, and `Kind:` meta-information of task plans into a
    Markdown frontmatter block.

-   FEATURE [code]: Task id in frontmatter
    Moved the task id from the `#   TASK <id>:` heading into an `Id:` frontmatter key.

-   FEATURE [code]: Legacy plan normalization
    Normalize legacy task plans into the Markdown frontmatter shape on load and rename them via
    their `Id:` frontmatter key.

-   FEATURE [code]: Status and properties keys
    Added the task plan frontmatter keys `Status:` and `Properties:`.

-   FEATURE [code]: Task list filtering
    Added `--include`/`-i` and `--exclude`/`-e` options to `ase-task-list` and `ase task list` for
    filtering the listed task plans.

-   FEATURE [docs]: Task lifecycle documentation
    Documented the task plan lifecycle states and their transitions (`docs/task-states.md`).

-   IMPROVEMENT [code]: Authoring form by default
    Let `ase_task_load` return the authoring form of a task plan by default and the
    rendering-prepared form only on demand.

-   IMPROVEMENT [code]: Bounded service log growth
    Bounded the unlimited growth of `.ase/service.log` by trimming it to its last 2000 lines
    whenever the background service is started on a file larger than 1 MB.

-   IMPROVEMENT [code]: Reduced service log noise
    Reduced the noise in `.ase/service.log` by capping the logged MCP tool call arguments and by
    demoting session handshakes, notifications, and stream opens to log level `debug`.

-   IMPROVEMENT [code]: Inherited service log level
    Let the detached background service adopt the log level of its spawning process, making `ase
    --log-level debug service start` log the full MCP traffic again.

0.9.54 (2026-08-03)
-------------------

-   IMPROVEMENT [code]: Shared code tenets
    Factored the tenet internalization of `ase-code-craft`, `ase-code-refactor`, and
    `ase-code-resolve` into the new shared `ase-common-code.md`.

-   FEATURE [code]: Kind header in task plans
    Added an optional `☯   Kind:` header line to the task plan format, stating the kind of change
    and hence the tenet set to honor (`ase-format-task.md`).

-   FEATURE [code]: Tenet set honored on implement
    Let `ase-task-preflight` and `ase-task-implement` honor the tenet set stated by the task plan,
    with inference fallback for plans without a `Kind` line.

-   FEATURE [code]: Worktree option for implement
    Added a `--worktree`/`-w` option to `ase-task-implement` for applying the change set inside a
    dedicated Git WorkTree.

-   FEATURE [docs]: Manpage full-text search
    Added a full-text search box with AND-combined keywords, fuzzy-matching fallback, and
    highlighted hits to the man-page browser.

-   FEATURE [docs]: Fit check panel
    Added a blunt "ASE is for you / ASE is not for you" Fit Check panel for fast self-qualification.

-   FEATURE [docs]: Methodology provenance strip
    Add a methodology provenance strip naming the classic methods baked into the skills and linking
    each to its manpage.

-   FEATURE [docs]: Testimonials carousel
    Added a testimonials pull-quote carousel for named practitioner endorsements.

-   FEATURE [docs]: Day in the Life timeline
    Added a "Day in the Life" timeline section annotating an engineer's workday with the firing ASE
    skills (`Section-Day.astro`, `index.astro`).

-   FEATURE [docs]: Deep-linkable manpages
    Made the skill man-pages deep-linkable via the `#help/<skill-id>` URL fragment, including
    History API integration, document title sync, and a copy-link button (`Modal-Help.astro`).

-   FEATURE [docs]: Sticky install bar
    Add a sticky install call-to-action bar to the website.

-   FEATURE [docs]: Terminal help mode
    Added an optional `help` mode to the Terminal component, turning each command row into a
    `data-help-id` trigger for its skill man-page (`Terminal.astro`).

-   IMPROVEMENT [code]: Stricter constitution rules
    Forbid guessing missing tool call parameters, demand verification of dependency APIs against
    local sources or the web, and require cleanup of scratch files (`ase-constitution.md`).

-   IMPROVEMENT [docs]: Tabbed terminal commands
    Place commands into tabs in Terminal components for cleaner display (`Terminal.astro`,
    `Section-Setup.astro`).

-   IMPROVEMENT [docs]: Dimmed placeholder rendering
    Render `[...]` placeholders dimmed and with a real ellipsis in Terminal commands
    (`Terminal.astro`).

-   IMPROVEMENT [docs]: Author experience mentioned
    Mention the author's software development and engineering experience (`Section-Author.astro`).

-   IMPROVEMENT [docs]: Footer author link
    Link the footer copyright author to the internal author section (`Page-Footer.astro`).

-   IMPROVEMENT [docs]: Header and strip polish
    Polished the header navigation spacing and made the methodology strip buttons stand out
    (`Page-Header.astro`, `Methodology-Strip.astro`).

-   UPDATE [docs]: Workflow diagram refresh
    Updated the workflow diagram (`docs/workflow.svg`, `pages/public/assets/workflow.svg`).

-   UPDATE [docs, infr]: Dependency upgrade
    Upgraded NPM dependencies (`pages/package.json`, `tool/package.json`).

-   REFACTOR [docs]: Highlights folded into fit check
    Bundled the productivity table into the Fit Check panel and dropped the now obsolete highlights
    section (`Section-Fit.astro`, `Section-Highlights.astro`).

0.9.53 (2026-08-02)
-------------------

-   IMPROVEMENT [code]: Subtitle in head and foot
    Support the `subtitle` attribute also for the `<ase-tpl-head/>` and `<ase-tpl-foot/>` template
    patterns (`ase-skill.md`).

-   IMPROVEMENT [code]: Precise sub-agent returns
    State the return values of the sub-agents more precisely (`plugin/agents/*.md`).

-   IMPROVEMENT [code]: Robust file and path handling
    Made untracked-file listing, branch deletion, and `~` expansion more robust
    (`ase-code-dissect`, `ase-meta-workflow`).

-   BUGFIX [code]: Unclosed template tags
    Correctly close the `<ase-tpl-head/>` and `<ase-tpl-foot/>` tags (`ase-common-dissect.md`).

-   CLEANUP [code]: Typo and wording polish
    Fixed a typo and polished wording (`ase-meta-workflow`, `ase-common-dissect.md`).

0.9.52 (2026-08-02)
-------------------

-   FEATURE [code]: Task dissection skill
    Added the `ase-task-dissect` skill for dissecting a task plan into sub-task plans.

-   FEATURE [code]: Change set dissection skill
    Added the `ase-code-dissect` skill for dissecting a change set into Git WorkTrees.

-   FEATURE [code]: Workflow generation skill
    Added the `ase-meta-workflow` skill for generating workflow orchestration skills.

-   FEATURE [code]: New control constructs
    Added the `<agent/>`, `<agent-consolidation/>`, `<skill/>`, and `<parallel/>` control constructs
    (`ase-control.md`).

-   FEATURE [code]: Finding id prefix option
    Added a `--prefix`/`-P` option to `ase-code-analyze` and `ase-arch-analyze` for prefixing the
    reported `P<n>`/`T<n>` finding ids.

-   IMPROVEMENT [code, infr]: Skill tag renamed
    Renamed the skill identification construct `<skill>` to `<purpose>` to free the `<skill>` tag
    for the new invocation construct (`ase-skill.md`, `stx.conf`, all `SKILL.md`).

-   IMPROVEMENT [code]: No breaks in code spans
    Forbid line breaks inside inline code spans when authoring task plans (`ase-format-task.md`).

-   IMPROVEMENT [code]: Anchored Git commands
    Anchor all Git commands at the repository root, name the patch files by part id, and remove them
    after use (`ase-code-dissect`).

-   IMPROVEMENT [code]: Tolerant dissection
    Tolerate a failing worktree creation and omit an empty `VERIFICATION` section in a part
    (`ase-code-dissect`, `ase-task-dissect`).

-   BUGFIX [code]: Broken lines in reused plans
    Fixed badly broken lines in reused task plans by returning the rendering-prepared content from
    `ase_task_save` (`ase-task.ts`, `ase-common-task.md`, `ase-task-edit`, `ase-task-grill`).

-   BUGFIX [code]: Bullet-independent matching
    Match the `**WHAT**`/`**WHY**` bullet points independent of their rendering-prepared bullet
    marker (`ase-task-reboot`).

-   BUGFIX [code]: Condensing normalization
    Normalize the rendering-prepared `◯` bullet markers, split inline code spans back into their
    authoring form, and align the re-wrap width with the ~100-character convention.

-   UPDATE [docs, infr]: Dependency upgrade
    Upgraded NPM dependencies (`pages/package.json`, `plugin/package.json`, `tool/package.json`).

-   CLEANUP [infr]: Statistics exclusion
    Excluded the generated `docs` SVG files from the project statistics (`etc/stx.conf`).

0.9.51 (2026-07-26)
-------------------

-   FEATURE [code]: Quotes finding skill
    Added the `ase-meta-quotes` skill for finding quotes for topic keywords.

-   FEATURE [code]: Proximity skill split
    Split the `ase-meta-proximity` skill into a skill and a reusable agent.

-   FEATURE [code]: Lint aspect narrowing
    Added `--include`/`-i` and `--exclude`/`-e` options to `ase-code-lint` for narrowing the checked
    code quality aspects.

-   IMPROVEMENT [code]: Descending finding order
    Report findings in descending order `HIGH`, `MEDIUM`, `LOW`, `ACCEPTED` in skills with a
    `--severity`/`-S` option.

-   IMPROVEMENT [code]: Redundancy payoff gate
    Gate redundancy findings on a 2:1 payoff ratio to avoid mere code relocation
    (`ase-code-lint.md`).

-   IMPROVEMENT [code]: Stronger approval typing
    Strengthen typing in the tool approval decision (`ase-hook.ts`).

-   BUGFIX [code]: Copilot reasoning effort
    Show the reasoning effort in the statusline also under GitHub Copilot CLI.

-   CLEANUP [code]: Hook code simplification
    Simplify the plugin root lookup, banner assembly, and blank lines (`ase-hook.ts`).

0.9.50 (2026-07-26)
-------------------

-   FEATURE [docs]: Marked external links
    Render all external links with an attached "↗" arrow symbol and open them in a new tab
    (`External-Links.astro`, `theme.css`, `BaseLayout.astro`).

-   IMPROVEMENT [docs]: Operation modes matrix
    Mark the matrix cells with "X" in the operation modes diagram (`docs/operation-modes.svg`,
    `docs/operation-modes.xlsx`, `pages/public/assets/operation-modes.svg`).

-   IMPROVEMENT [code]: Journalist persona details
    Request concise prose sentences for the `journalist` persona details (`ase-persona.md`).

-   UPDATE [docs]: Workflow diagram fixes
    Fix typos and add a legend in the workflow diagram (`docs/workflow.svg`,
    `docs/workflow.graffle`, `pages/public/assets/workflow.svg`).

-   UPDATE [infr]: Dependency upgrade
    Upgrade NPM dependencies (`plugin/package.json`, `tool/package.json`).

-   CLEANUP [code]: Smaller constitution
    Size-optimize the constitution by dropping the Copilot session banner and hint templates
    (`ase-constitution.md`, `ase-persona.md`).

-   CLEANUP [docs]: Website wording polish
    Polish wording and markup across the website sections (`Section-Author.astro`,
    `Section-Compat.astro`, `Section-Workflows.astro`).

0.9.49 (2026-07-26)
-------------------

-   FEATURE [code]: Guidance level configuration
    Added the `agent.guidance` config parameter with the levels `none`, `minimal`, `normal`
    (default), and `verbose`.

-   FEATURE [code]: Configuration skill
    Added the `ase-meta-config` skill mirroring the non-interactive `ase config` subcommands.

-   FEATURE [code]: Config listing MCP tool
    Added the `ase_config_list` MCP tool listing all effective config entries with their scope
    (`ase-config.ts`).

-   FEATURE [code]: Statusline padding option
    Added a `--padding`/`-p` option (default `0`) padding the statusline lines with N spaces on each
    side (`ase-statusline.ts`, `ase-setup.ts`).

-   FEATURE [code]: Guidance-aware skills
    Honor `agent.guidance` in the skills through a new `Guidance Hint Level` section and a new
    `<ase-tpl-hint level="..."/>` template pattern (`ase-skill.md`).

-   FEATURE [code]: Guidance-gated closing hints
    Added guidance-gated closing hints to eleven skills and to the option-parsing and task-argument
    error paths (`ase-getopt.md`, `ase-common-task.md`).

-   IMPROVEMENT [code]: Gated skill chrome
    Gate the skill identification chrome and the parsed-options line on the higher guidance levels
    (`ase-skill.md`, `ase-getopt.md`).

-   IMPROVEMENT [code]: Tool option in statusline setup
    Append the `--tool` option to the generated statusline command in setup (`ase-setup.ts`).

-   BUGFIX [code]: Wrong session banner target
    Emitted the model-side session banner for GitHub Copilot CLI instead of OpenAI Codex CLI, as
    only the latter supports the hook `systemMessage` field (`ase-constitution.md`).

-   UPDATE [docs]: Workflow diagram refresh
    Refreshed the workflow diagram (`docs/workflow.svg`, `pages/public/assets/workflow.svg`).

-   CLEANUP [code]: Persona skill removed
    Removed the `ase-meta-persona` skill and the `ase_persona` tool, as both are subsumed by
    `ase-meta-config` and the `agent.persona` config key.

0.9.48 (2026-07-25)
-------------------

-   IMPROVEMENT [code]: Portable context window
    Probe live-context fields for a portable and correct context window in statusline `%C`
    (`ase-statusline.ts`).

-   IMPROVEMENT [code]: Cached task storage spec
    Cache the task storage specification to avoid re-parsing the layered config chain
    (`ase-task.ts`).

-   IMPROVEMENT [code]: Cached project root lookup
    Cache the `git rev-parse --show-toplevel` project root lookup (`ase-config.ts`).

-   IMPROVEMENT [code]: Robust service probing
    Make service probing robust against connection errors (`ase-mcp.ts`, `ase-service.ts`).

-   IMPROVEMENT [code]: Basedir traversal rejection
    Reject configured basedirs with parent traversal segments (`ase-artifact.ts`, `ase-config.ts`).

-   IMPROVEMENT [code]: Hoisted option computations
    Hoist invariant computations out of the option iterations (`ase-getopt.ts`).

-   IMPROVEMENT [code]: Compact command proposal
    Render the skill command proposal more compactly (`ase-help-intent/SKILL.md`).

-   BUGFIX [code]: Exit code on termination
    Honor `process.exitCode` on graceful termination (`ase.ts`).

-   BUGFIX [code]: Argument reassembly quoting
    Shell-quote Commander-parsed arguments when reassembling them (`ase-getopt.ts`).

-   BUGFIX [code]: GitHub URL variants
    Support SSH and scp-style GitHub repository URLs when fetching stars (`ase-skills.ts`).

-   BUGFIX [code]: KV get value cloning
    Clone also the return value of the KV get operation (`ase-kv.ts`).

-   BUGFIX [code]: Log append error handling
    Catch errors on the log file append operation (`ase-hook.ts`).

-   BUGFIX [code]: Statusline exception handling
    Use a regular exception handler in `main` for process termination (`ase-statusline.ts`).

-   REFACTOR [code]: Common stdio module
    Move stdin/stdout handling into a common `ase-stdio.ts` module (`tool/src/*.ts`).

-   CLEANUP [code]: CLI source simplification
    Remove redundancies and simplify code across the `ase` CLI sources (`tool/src/*.ts`).

0.9.47 (2026-07-25)
-------------------

-   FEATURE [code]: Skill manpage skill
    Add the `ase-help-skill` skill showing the manual page of an ASE skill by (abbreviated) name or
    fuzzy purpose.

-   IMPROVEMENT [code]: Intent skill renamed
    Rename the skill `ase-meta-intent` to `ase-help-intent` to align it with the `ase-help-xxx`
    skill family.

-   IMPROVEMENT [code]: Hand-sorted skill catalog
    Ship a hand-sorted skill catalog instead of generating it (`ase-help-skill/catalog.md`).

-   IMPROVEMENT [code]: Open task cleanup
    Delete still-open tasks when a skill exits early (`ase-skill.md`).

-   IMPROVEMENT [code]: Non-empty legacy directory
    Keep a non-empty legacy per-task directory and warn instead of removing it (`ase-task.ts`).

-   IMPROVEMENT [code]: Task basedir containment
    Ensure the task base directory cannot escape the project root (`ase-task.ts`).

-   IMPROVEMENT [code]: Hook payload validation
    Harden hook payload validation against raw objects (`ase-hook.ts`).

-   IMPROVEMENT [code]: Faster Markdown preparation
    Speed up paragraph checking in Markdown preparation (`ase-markdown.ts`).

-   IMPROVEMENT [code]: Stronger persona typing
    Strengthen typing in the persona command (`ase-persona.ts`).

-   IMPROVEMENT [docs]: Help family on website
    List the `ase-help-*` family in the website Design section (`Section-Design.astro`).

-   IMPROVEMENT [docs]: Help skills sorted first
    Sort the help skills to the top of the skill group (`skills.ts`).

-   BUGFIX [code]: MCP reconnect buffering
    Buffer MCP messages arriving during an HTTP reconnect instead of discarding them (`ase-mcp.ts`).

-   BUGFIX [code]: Log stream flushing
    Close the log stream and flush pending writes on termination (`ase-log.ts`, `ase.ts`).

-   BUGFIX [code]: Hard-coded harness name
    Render the harness name instead of a hard-coded `claude` in statusline `%V`
    (`ase-statusline.ts`).

-   BUGFIX [code]: Missing user scope
    Add the missing user scope to the config default scope chain (`ase-config.ts`).

-   BUGFIX [code]: Truncated stdout writes
    Avoid truncated stdout writes (`ase-compat.ts`, `ase-config.ts`).

-   BUGFIX [code]: Breaks in backtick spans
    Avoid line breaks within backtick spans in skill help pages (`help.md`).

-   UPDATE [docs]: Opus 5 compatibility
    Mark Anthropic Claude Opus 5 as fully supported (`Section-Compat.astro`).

-   UPDATE [docs]: Workflow diagram refresh
    Update the workflow diagram (`workflow.svg`, `workflow.graffle`, `workflow.pdf`).

-   UPDATE [docs]: Dependency upgrade
    Upgrade NPM dependencies (`pages/package.json`).

-   CLEANUP [code]: CLI source simplification
    Remove redundancies and simplify code across the `ase` CLI sources (`tool/src/*.ts`).

-   CLEANUP [code]: Memoized statusline lookups
    Memoize repeated lookups in the statusline command (`ase-statusline.ts`).

0.9.46 (2026-07-25)
-------------------

-   FEATURE [code]: Intent routing skill
    Add the `ase-meta-intent` skill routing a free-text intent to a generated `/ase-xxx-xxx`
    command.

-   FEATURE [code]: Topic proximity skill
    Add the `ase-meta-proximity` skill determining a topic's parent/sibling/child proximity,
    optionally grounded and navigable.

-   FEATURE [code]: ELI5 explanation skill
    Add the `ase-meta-eli5` skill explaining topics "like I'm 5", optionally Web-grounded.

-   IMPROVEMENT [code]: GRILL as next step
    Allow `ase-code-{craft,refactor,resolve}` to accept `--next GRILL` (`SKILL.md`).

-   IMPROVEMENT [code]: Empty grounding warning
    Warn when Web grounding yields no facts in `ase-meta-proximity` (`SKILL.md`).

-   IMPROVEMENT [code]: Dialog answer range
    Allow 2 to 9 answer lines in custom dialogs (`ase-dialog.md`).

-   IMPROVEMENT [docs]: Workflow diagram update
    Update the workflow diagram for the latest skill additions (`workflow.svg`).

-   IMPROVEMENT [infr]: Execa in install step
    Use `execa` for another install step (`etc/stx.conf`).

-   UPDATE [infr]: Dependency upgrade
    Upgrade NPM dependencies (`pages/package.json`, `tool/package.json`).

0.9.45 (2026-07-21)
-------------------

-   FEATURE [code]: Foreign AI harness bridge
    Support querying foreign AIs via an MCP-to-agent-harness bridge (`ase-setup.ts`,
    `ase-meta-chat.md`).

-   FEATURE [code]: Grounding commandment
    Add a grounding commandment favoring evidence and references over model knowledge
    (`ase-constitution.md`).

-   IMPROVEMENT [code]: Smaller unified diffs
    Force smaller unified diffs in `ase-code-lint` and `ase-docs-proofread` (`SKILL.md`, agents).

-   IMPROVEMENT [code]: Numbered findings
    Number the findings in `ase-code-lint` and `ase-docs-proofread` (`SKILL.md`).

-   IMPROVEMENT [code]: Refined import handling
    Treat `TASK` differently and refine the `ase-sync-import` handling (`SKILL.md`).

-   IMPROVEMENT [code]: Quorum description and tool
    Improve the `ase-meta-quorum` description and add the missing `TaskUpdate` tool (`SKILL.md`).

-   IMPROVEMENT [code]: More changelog cases
    Support more cases and be more precise in `ase-meta-changelog` (`SKILL.md`).

-   IMPROVEMENT [docs]: Compat matrix update
    Update the website compat matrix to GPT 5.6 and tighten the table spacing
    (`Section-Compat.astro`).

-   IMPROVEMENT [docs]: Fable compatibility
    Mark Fable as fully supported and in primary focus (`Section-Compat.astro`).

-   BUGFIX [code]: Text corrections
    Fix grammar, wording, references, and placeholders across skills and meta files.

-   REFACTOR [code]: Shared task meta file
    Reduce redundancies in the task skills via a shared `ase-common-task.md` (`SKILL.md`).

-   REFACTOR [code]: Task skill macros
    Reduce redundancy via a macro definition in task skills (`ase-task-*/SKILL.md`).

-   CLEANUP [code]: Skill convention alignment
    Align the skill structure, style, and references to the repo-wide convention.

-   CLEANUP [code]: Stray frontmatter lines
    Remove stray non-portable `model` frontmatter lines (`ase-meta-search.md`,
    `ase-arch-analyze/SKILL.md`).

0.9.44 (2026-07-20)
-------------------

-   IMPROVEMENT [code]: Hardened Bash approval
    Harden the Bash command approval with stricter validation in hook processing (`ase-hook.ts`).

-   IMPROVEMENT [code]: Anchored ignore patterns
    Support `/xxx`-anchored `.gitignore` patterns and reject `..` filenames (`ase-artifact.ts`).

-   IMPROVEMENT [code]: Task tool session validation
    Validate sessions in task MCP tools and cache `projectRoot` results (`ase-task.ts`).

-   IMPROVEMENT [code]: Normalized error outputs
    Normalize error outputs by dropping tool prefixes (`ase-config.ts`, `ase-kv.ts`,
    `ase-persona.ts`).

-   IMPROVEMENT [code]: Hardened error handling
    Harden error handling in the setup, service, log, diagram, and meta commands (`ase-*.ts`).

-   IMPROVEMENT [code]: Key masking in setup
    Mask more key information and encode the Exa API key in the URL (`ase-setup.ts`).

-   IMPROVEMENT [code]: Boxing and help options
    Honor grey boxing in `ase-code-lint` and add `-h`/`--help` to `ase-meta-compat` (`SKILL.md`).

-   IMPROVEMENT [code]: Wording precision
    Refine the wording and precision across the plugin skills, agents, and meta files.

-   IMPROVEMENT [docs]: Website zoom and links
    Improve the website diagram zoom handling and external links (`Modal-Image.astro`,
    `Section-Author.astro`).

-   IMPROVEMENT [docs]: Source map support
    Support `.js.map` files in the website build (`astro.config.mjs`).

-   IMPROVEMENT [infr]: Local install scripts
    Allow more install scripts and run `allowScripts` locally via `execa` (`etc/stx.conf`,
    `package.json`).

-   BUGFIX [code]: Markdown span rendering
    Fix the Markdown span rendering for unclosed backticks, paragraph crossing, and span close
    (`ase-markdown.ts`).

-   BUGFIX [code]: UTF-8 chunk boundaries
    Handle multi-byte UTF-8 sequences spanning chunk boundaries (`ase-service.ts`).

-   BUGFIX [code]: Restart under changed project
    Fix service restarts under a changed project id (`ase-mcp.ts`).

-   BUGFIX [code]: Metric and scoring edge cases
    Clamp the statusline metric and fix the skill scoring edge cases (`ase-statusline.ts`,
    `ase-skills.ts`).

-   BUGFIX [code]: Log stream and TTY detection
    Fix the log stream error handling and the stderr TTY detection (`ase-log.ts`).

-   BUGFIX [code]: Config get locking
    Align the `ase config get` locking behavior with its MCP tool counterpart (`ase-config.ts`).

-   BUGFIX [code]: Text corrections
    Fix the references, placeholders, grammar, and wording across skills and meta files.

-   BUGFIX [docs]: Website DOM fixes
    Fix the clipboard copying, DOM id uniqueness, invalid classes, and typos on the website.

-   BUGFIX [infr]: Pages dependency pinning
    Fix the `pages` dependency pinning via a `typopro-web` override (`pages/package.json`).

-   UPDATE [infr]: Dependency upgrade
    Upgrade NPM dependencies across all workspaces (`package.json`).

-   CLEANUP [code]: CLI source simplification
    Remove redundancies and simplify code across the `ase` CLI sources (`tool/src/*.ts`).

-   CLEANUP [code]: Formatting cleanup
    Cleanup the formatting, alignment, comments, and stray blank lines across the sources.

-   CLEANUP [docs]: Website component cleanup
    Cleanup and simplify the website components (`pages/src/**`).

-   CLEANUP [infr]: Repository URL alignment
    Align the repository URLs in all `package.json` files and drop unused ESLint code.

-   REFACTOR [code]: Markdown pass split
    Split the Markdown preparation into one function per pass (`ase-markdown.ts`).

-   REFACTOR [code]: Merged functions
    Merge nearly identical functions and use lookup tables (`ase-task.ts`, `ase-setup.ts`).

-   REFACTOR [docs]: Header lookup structure
    Replace the conditional website header logic with a lookup data structure (`Page-Header.astro`).

0.9.43 (2026-07-09)
-------------------

-   CLEANUP [infr]: Transitive dependency removal
    Upgrade dependencies to eliminate `es5-ext` transitively.

0.9.42 (2026-07-09)
-------------------

-   CLEANUP [infr]: Top-level install scripts
    Disable the `es5-ext` install scripts also at top-level.

0.9.41 (2026-07-09)
-------------------

-   UPDATE [infr]: Dependency upgrade
    Upgrade NPM dependencies and add the missing `json-asty` dependency (`package.json`).

-   CLEANUP [infr]: Install script disabling
    Disable the `es5-ext` install scripts (`package.json`).

0.9.40 (2026-07-06)
-------------------

-   IMPROVEMENT [docs]: Setup section rendering
    Improve the website Setup section rendering and right-side placement (`Section-Setup.astro`).

-   IMPROVEMENT [docs]: Scroll-reveal animations
    Add more scroll-reveal content animations across the website sections (`Section-*.astro`,
    `Video-Row.astro`).

-   IMPROVEMENT [docs]: Mobile comparison table
    Refine the Highlights comparison table for mobile readability, positioning, and richer markup
    (`Section-Highlights.astro`, `comparison.ts`).

-   IMPROVEMENT [docs]: Feedback contributor credits
    Credit further feedback contributors in the website Author section (`Section-Author.astro`).

-   BUGFIX [docs]: Indentation and glow fixes
    Fix the HTML element indentation, section glows, and a typo across the website sections
    (`Section-*.astro`).

-   CLEANUP [docs]: Comparison table markup
    Clean up the Highlights comparison table markup (`Section-Highlights.astro`, `comparison.ts`).

-   CLEANUP [infr]: Unneeded dependency
    Drop the unneeded top-level `json-asty` dependency (`package.json`).

0.9.39 (2026-07-05)
-------------------

-   FEATURE [docs]: Approach comparison table
    Add an old-school/AI-native/AI-advanced comparison table to the website Highlights section
    (`Section-Highlights.astro`, `comparison.ts`).

-   FEATURE [docs]: License reference
    Add a license reference to the README (`README.md`).

-   IMPROVEMENT [docs]: Hero attention drawing
    Refine the Hero attention drawing and dim coloring (`Hero.astro`).

-   IMPROVEMENT [docs]: Setup section rendering
    Improve the website Setup section rendering (`Section-Setup.astro`).

-   IMPROVEMENT [docs]: README layout polish
    Refine the README line breaks and image ordering (`README.md`).

-   UPDATE [docs]: Banner image update
    Update the banner image (`docs/ase-banner.png`).

0.9.38 (2026-07-05)
-------------------

-   FEATURE [code, docs, infr]: Statusline setup commands
    Add the `ase setup statusline activate|deactivate` commands (`ase-setup.ts`,
    `Section-Setup.astro`, `package.json`).

-   BUGFIX [code]: Custom dialog rendering
    Harden the custom-dialog rendering against wrong glyph/padding output (`ase-dialog.md`,
    `ase-skill.md`).

0.9.37 (2026-07-04)
-------------------

-   FEATURE [code]: Project boxing wiring
    Wire the `project.boxing` transparency classification (`white`/`grey`/`black`) into the
    artifact-touching skills.

-   FEATURE [code]: Artifact kind tags
    Add `[<artifact-kind>]` tag support to the `ase-meta-changelog` skill (`SKILL.md`, `help.md`).

-   IMPROVEMENT [code, docs]: Boxing surfaced
    Surface `project.boxing` in the configuration docs and export it into the session environment
    and status line (`docs/configuration.md`, `ase-hook.ts`, `ase-constitution.md`).

-   IMPROVEMENT [docs]: Author credited in Hero
    Credit the author as renowned in the website Hero section (`Hero.astro`).

-   CLEANUP [docs]: Hero top spacing
    Reduce the Hero top spacing by dropping the `mt-1` margin (`Hero.astro`).

0.9.36 (2026-07-04)
-------------------

-   IMPROVEMENT [code]: Dependency weight penalties
    Add tiered staleness (`--staleness`) and small-scope (`--small-scope`) dependency-weight
    penalties to `ase-arch-discover`.

-   UPDATE [infr]: GitHub Action upgrade
    Upgrade the GitHub Action `actions/setup-node` from v4 to v5 (`static.yml`).

-   UPDATE [docs]: Reference documentation sync
    Sync the tool and plugin reference documentation with the current implementation
    (`docs/usage-plugin.md`, `docs/usage-tool.md`).

0.9.35 (2026-07-04)
-------------------

-   FEATURE [docs]: Scope option documented
    Document the `--scope` option in the website Setup section (`Section-Setup.astro`,
    `Terminal.astro`).

-   IMPROVEMENT [code]: Parallel agent spawning
    Fan out the Agent spawning with parallelism across skills to gain performance
    (`ase-code-analyze.md`, `ase-code-lint`, `ase-docs-proofread`, `ase-meta-quorum`, `-search`).

-   IMPROVEMENT [code]: Implicit default scope
    Drop the explicit `--scope user` since it is the default (`ase-setup.ts`).

-   IMPROVEMENT [docs]: Compatibility statements
    Refine the compatibility statements for Sonnet and Fable (`Section-Compat.astro`).

-   IMPROVEMENT [docs]: Feedback contributor credits
    Credit the feedback contributors in the website Author section (`Section-Author.astro`).

-   BUGFIX [code]: Agent response and names
    Fix the Agent response handling and give tasks unique names across skills (`ase-*/SKILL.md`).

-   BUGFIX [code]: In-flight calculation
    Fix the "in flight" calculations on service socket close (`ase-service.ts`).

-   BUGFIX [code, docs]: Proofread results applied
    Fix the proofread results across the website copy, docs, and skills (website, `README.md`,
    skills).

-   UPDATE [infr]: Dependency upgrade
    Upgrade NPM dependencies across all workspaces (`package.json`, `pages/package.json`,
    `plugin/package.json`, `tool/package.json`).

-   CLEANUP [infr]: Repository layout verbosity
    Reduce the `AGENTS.md` repository-layout section verbosity (`AGENTS.md`).

-   CLEANUP [code]: Unused user-dialog meta
    Remove the unused user-dialog meta to stop the LLM from triggering it (`ase-dialog.md`).

0.9.34 (2026-07-02)
-------------------

-   FEATURE: Setup scope option
    Add a `-s, --scope <user|project|local>` option to `ase setup install/update/uninstall/enable/
    disable` and `ase setup mcp activate/deactivate`.

-   FEATURE: Video embed and QR modal
    Add a YouTube video embed and a QR-code modal to the website (`Hero-Video.astro`,
    `Modal-YouTube.astro`, `Modal-QR.astro`, `QR-Code.astro`, `Page-Footer.astro`).

-   FEATURE: Sonnet 5 in compat matrix
    Add Anthropic Claude Sonnet 5 to the website compatibility matrix (`Section-Compat.astro`).

-   IMPROVEMENT: Justified body text
    Justify the body text blocks across the website sections with hyphenation support (`theme.css`,
    `Hero.astro`, `Section-*.astro`).

-   IMPROVEMENT: Hero rendering refinement
    Refine the Hero rendering and layout once more (`Hero.astro`).

-   IMPROVEMENT: Agentic levels diagram
    Update the agentic-levels diagram with new additional dimensions (`agentic-levels.svg`,
    `Section-Usage.astro`).

-   IMPROVEMENT: Hamburger menu width
    Fixate the width of the hamburger menu icon (`Page-Header.astro`).

0.9.33 (2026-06-29)
-------------------

-   FEATURE: Typing demo page
    Add an internal typing-demo page for rendering a banner (`typing-demo.astro`,
    `typing-demo.mjs`).

-   IMPROVEMENT: Consistent tool naming
    Use the consistent "Anthropic Claude Code CLI" naming across the docs, website, and tool
    (`README.md`, `AGENTS.md`, website, tool).

-   IMPROVEMENT: Hero rendering refinement
    Refine the Hero rendering, text, height, and spacing (`Hero.astro`, `Typing-Demo.astro`,
    `Section-Design.astro`, `Section-Setup.astro`).

-   IMPROVEMENT: Top-N typing demo commands
    Add a count option to render just the top-N commands in the typing demo (`Typing-Demo.astro`).

-   IMPROVEMENT: Star-this-project animation
    Add a star-this-project animation and script to the Hero (`Hero.astro`, `gh-star.gif`,
    `gh-star.sh`).

-   IMPROVEMENT: Precise compatibility claims
    Be more precise about compatibility in the website Compat section (`Section-Compat.astro`).

-   IMPROVEMENT: Diagram zoom button
    Add a zoom button to the website diagrams (`Diagram.astro`, `Video-Embed.astro`).

-   IMPROVEMENT: Local Playr icon
    Provide a local Playr SVG icon and re-add the video speed control (`Modal-Video.astro`,
    `astro.config.mjs`).

-   IMPROVEMENT: Project links and credits
    Add project links and feedback credits to the Author and Footer sections
    (`Section-Author.astro`, `Page-Footer.astro`).

-   IMPROVEMENT: Signet before author name
    Use the signet in front of the author name (`Section-Author.astro`).

-   IMPROVEMENT: Single-column small viewports
    Step down to single-column grids on small viewports (`Section-Author.astro`).

-   IMPROVEMENT: Robots file emission
    Emit a `robots.txt` file (`astro.config.mjs`).

-   IMPROVEMENT: Reduced font scope
    Reduce the font scope to shrink the generated site size (`theme.css`).

-   IMPROVEMENT: Banner image update
    Update the banner image (`docs/ase-banner.png`).

-   UPDATE: Dependency upgrade
    Upgrade dependencies (`package.json`).

-   CLEANUP: Tool-neutral constitution
    Make the ASE constitution not Claude-Code-CLI-specific (`ase-constitution.md`).

-   CLEANUP: Website component cleanup
    Clean up the Usage and Author website components (`Section-Usage.astro`,
    `Section-Author.astro`).

-   CLEANUP: Obsolete import
    Remove an obsolete import (`Page-Footer.astro`).

0.9.32 (2026-06-28)
-------------------

-   FEATURE: Meta file command
    Add an `ase meta <file>` command to load ASE meta files from user skills (`ase-meta.ts`,
    `ase.ts`).

-   FEATURE: Demo skill under version control
    Place the demo `hello` skill under version control (`.claude/skills/hello/`).

-   IMPROVEMENT: Stdout writing helper
    Add a stdout writing helper to avoid output truncations (`ase-stdout.ts`, `ase-artifact.ts`,
    `ase-hook.ts`, `ase-task.ts`).

-   IMPROVEMENT: Plugin root read approval
    Auto-approve Read operations targeting files under the plugin root (`ase-hook.ts`).

0.9.31 (2026-06-28)
-------------------

-   IMPROVEMENT: Section annotations
    Add annotations across the website sections with a flat variant (`Annotation.astro`,
    `Section-*.astro`).

-   IMPROVEMENT: Responsive rendering
    Further improve the mobile/responsive rendering and header spacing of the website (`Hero.astro`,
    `Page-Header.astro`, `Section-Compat.astro`, `Typing-Demo.astro`).

-   IMPROVEMENT: Hamburger menu closing
    Close the hamburger menu and clear the URL on outside click/top (`Page-Header.astro`,
    `Progress.astro`).

-   IMPROVEMENT: Author section links
    Add project links to the website Author section (`Section-Author.astro`).

-   IMPROVEMENT: Diagram coloring
    Improve the coloring of the agentic-levels diagram (`docs/`, `pages/public/assets/`).

-   IMPROVEMENT: Typing demo prompt
    Align the Typing-Demo prompt with the other terminals (`Typing-Demo.astro`).

-   CLEANUP: Website proofread fixes
    Fix the wording and proofread findings across the website sections (`Section-*.astro`).

-   CLEANUP: Ignore temporary files
    Ignore more macOS and temporary files (`.gitignore`).

0.9.30 (2026-06-27)
-------------------

-   IMPROVEMENT: Website highlights rework
    Extend, reorder, and add brainstorming to the website highlights (`highlights.ts`).

-   IMPROVEMENT: README content imported
    Import more README content into the website Usage section (`Section-Usage.astro`).

-   IMPROVEMENT: Role experience assumption
    Mention the role-experience assumption in the website Design section (`Section-Design.astro`).

-   IMPROVEMENT: Friendlier Hero quote
    Make the Hero quote even more friendly (`Hero.astro`).

-   BUGFIX: Grammar problems
    Fix grammar problems (`README.md`).

-   BUGFIX: Trailing dot in examples
    Remove the trailing dot in the persona pyramid-format examples (`ase-persona.md`).

-   UPDATE: License switch
    Switch the distribution license from GPL-3.0 to Apache-2.0 (`LICENSE.txt`, file headers).

-   CLEANUP: Redundant README content
    Remove the README content already present on the website (`README.md`).

0.9.29 (2026-06-27)
-------------------

-   FEATURE: Journalist persona
    Add a fifth `journalist` persona and reimplement all persona styles (`ase-persona.md`,
    `ase-meta-persona`, `ase-persona.ts`, `ase-config.ts`).

-   IMPROVEMENT: Pages workspace integration
    Integrate the `pages/` workspace into the top-level build orchestration (`etc/stx.conf`).

-   UPDATE: Diagram re-rendering
    Re-render the workflow and agentic-levels diagrams (`docs/`, `pages/public/assets/`).

-   CLEANUP: Skill manpage cleanup
    Clean up the skill manpages (`help.md` files).

-   CLEANUP: Author component cleanup
    Clean up the website author component (`Section-Author.astro`).

0.9.28 (2026-06-26)
-------------------

-   FEATURE: Journalist persona
    Add a fifth `journalist` persona with pyramid-structured title/core/detail bullets
    (`ase-persona.md`, `ase-meta-persona`, `ase-persona.ts`, `ase-config.ts`).

-   IMPROVEMENT: Persona rule refinement
    Refine the persona rules and default an invalid persona to engineer (`ase-persona.md`).

-   IMPROVEMENT: Hero annotations and quotes
    Add a fade-in/out stargazer scripting-hint annotation and swipe through multiple quotes on the
    Hero (`Annotation.astro`, `Hero.astro`, `package.json`).

-   IMPROVEMENT: Darker modal background
    Darken the modal background (`Modal.astro`).

-   IMPROVEMENT: Pages area documented
    Document the `pages/` area in the repository layout (`AGENTS.md`).

-   BUGFIX: Astro newline trimming
    Fix the rendering under the latest Astro compiler trimming newlines (website components).

-   UPDATE: TypoPRO fonts only
    Switch the website to TypoPRO fonts only (`package.json`, `theme.css`).

-   UPDATE: Tool dependency upgrade
    Upgrade the tool dependencies (`tool/package.json`).

-   CLEANUP: Playwright directory ignored
    Ignore the Playwright temporary directory (`pages/.gitignore`).

0.9.27 (2026-06-26)
-------------------

-   IMPROVEMENT: Design assumptions section
    Add a Design Assumptions section and reorder the highlights on the website
    (`Section-Design.astro`, `highlights.ts`).

-   IMPROVEMENT: HTML help modal
    Render the skill manpages as an HTML help modal instead of GitHub links (`Modal-Help.astro`,
    `Section-Usage.astro`, `skills.ts`).

-   IMPROVEMENT: Copilot dialog handling
    Improve the Copilot dialog result mapping, no-key case, and start-over precision
    (`ase-dialog.md`).

-   IMPROVEMENT: Box drawing alignment
    Align the box drawing and be more precise (`ase-skill.md`).

-   IMPROVEMENT: Invalid persona default
    Provide a default for an invalid persona (`ase-persona.md`).

-   IMPROVEMENT: Complete artifact kinds
    Complete the kinds of artifacts (`ase-format-meta.md`).

-   BUGFIX: Dialog ERROR fall-through
    Fix the ERROR result falling through to the label-mapping in all dialog branches
    (`ase-dialog.md`).

-   BUGFIX: Break construct definition
    Explicitly define the `<break/>` control construct (`ase-control.md`).

-   BUGFIX: Empty relations in export
    Omit empty relations in the export and fix the cross-references (`ase-format-spec.md`).

-   BUGFIX: Wrong name reference
    Fix a name reference (`ase-tenets.md`).

-   CLEANUP: Persona wording
    Clean up the persona wording (`ase-persona.md`).

-   CLEANUP: Placeholder definition order
    Define the placeholders before use (`ase-format-meta.md`).

0.9.26 (2026-06-24)
-------------------

-   FEATURE: Deterministic session banner
    Add a deterministic session-start banner via `systemMessage` (`ase-hook.ts`,
    `ase-constitution.md`).

-   IMPROVEMENT: Workflows section build-out
    Build out the website Workflows section and apply terminal-styled boxes (`pages/` Astro
    components).

-   IMPROVEMENT: Persona ruleset rewrite
    Rewrite the persona ruleset without control structures and force a re-evaluation of the persona
    rules (`ase-persona.md`, `ase-meta-persona` skill).

-   IMPROVEMENT: Unchanged persona reported
    Report when the persona did not change (`ase-meta-persona` skill).

-   IMPROVEMENT: On-demand tenet loading
    Load the tenets on-demand from skills again to shrink the constitution (`ase-constitution.md`,
    `ase-tenets.md`, 5 `SKILL.md` files).

-   BUGFIX: Safari waves rendering
    Fix the waves rendering on Safari and improve the Terminal/Hero/Author rendering (`pages/` Astro
    components).

-   BUGFIX: Author name typo
    Fix a typo in the author name (`Section-Author.astro`).

-   CLEANUP: Constitution size reduction
    Reduce the constitution size and avoid persona-conflicting style hints
    (`ase-constitution.md`).

-   CLEANUP: Website text polish
    Polish the website texts, wording, and English (`pages/` Astro components).

0.9.25 (2026-06-23)
-------------------

-   IMPROVEMENT: Website polish
    Polish the website styling and extend the website content (again).

0.9.24 (2026-06-22)
-------------------

-   IMPROVEMENT: Website polish
    Polish the website styling and extend the website content.

0.9.23 (2026-06-22)
-------------------

-   FEATURE: Astro-based website
    First cut for a real ase.tools website based on the Astro framework.

0.9.22 (2026-06-20)
-------------------

-   FEATURE: Artifact export skill
    Add the `ase-sync-export` skill to export the artifact content into side-by-side files
    (`ase-sync-export` skill).

-   FEATURE: Per-artifact export rules
    Add per-artifact `Export:` rules and a side-by-side export convention (`ase-format-meta.md`,
    `ase-format-spec.md`, `ase-format-arch.md`).

-   FEATURE: SVG diagram output
    Add an SVG output format to the diagram facility via `beautiful-mermaid` (`ase-diagram.ts`).

-   IMPROVEMENT: Custom dialog enforced
    Enforce the custom-dialog definition over the built-in dialog tool across skills (13 `SKILL.md`
    files).

-   UPDATE: Skill registration and count
    Register the new `ase-sync-export` skill and refresh the skill count from 38 to 39
    (`AGENTS.md`, `README.md`).

-   CLEANUP: Workflow diagram cleanup
    Clean up the workflow diagram (`docs/workflow.*`).

-   REFACTOR: Alphabetical field order
    Reorder the Technology Stack component fields alphabetically (`ase-format-arch.md`).

0.9.21 (2026-06-19)
-------------------

-   FEATURE: Technology Stack artifact
    Add the Technology Stack (TS) artifact to the Architecture format (`ase-format-arch.md`).

-   FEATURE: Sync Mode overview entry
    Add the Sync Mode to the operation-modes overview (`README.md`).

-   IMPROVEMENT: More USP entries
    Add more USP entries for the sync/implement/resolve/refactor/analyze skills (`README.md`).

-   IMPROVEMENT: Operation mode wording
    Refine the Funnel Mode and Sync Mode operation-mode wording (`README.md`).

-   BUGFIX: Hard-coded artifact basedir
    Do not hard-code the artifact base directory (`ase-format-arch.md`, `ase-format-spec.md`).

-   BUGFIX: Wrong skill count
    Fix the skill count from 37 to 38 (`README.md`).

-   UPDATE: Diagram refresh
    Refresh the building-blocks and workflow diagrams (Graffle/SVG/PDF).

0.9.20 (2026-06-18)
-------------------

-   FEATURE: Foreign source import skill
    Add the `ase-sync-import` skill to import foreign sources into target artifact kinds
    (`ase-sync-import` skill).

-   IMPROVEMENT: Bidirectional sync options
    Use options for source/target with bidirectional sync, and improve the examples and
    cross-references (`ase-sync-reconcile` skill).

-   UPDATE: Operation modes update
    Update the operation-modes matrix and diagram (`docs/operation-modes.*`).

-   UPDATE: Documentation sync
    Update the documentation from the latest code status quo (`AGENTS.md`).

0.9.19 (2026-06-18)
-------------------

-   UPDATE: User documentation reconciled
    Reconcile the user documentation with the current code status quo (`README.md`,
    `docs/configuration.md`, `docs/usage-plugin.md`, `docs/usage-tool.md`).

-   REFACTOR: Update skill renamed
    Rename the `ase-meta-update` skill to `ase-sync-reconcile` (`ase-sync-reconcile` skill).

0.9.18 (2026-06-17)
-------------------

-   IMPROVEMENT: More powerful update skill
    Give the `ase-meta-update` skill more power (`ase-meta-update` skill).

-   REFACTOR: Reusable tenets file
    Factor out the reusable tenets into an own `meta/ase-tenets.md` file (`ase-tenets.md`,
    `ase-constitution.md`).

-   UPDATE: Dependency upgrade
    Upgrade NPM dependencies.

0.9.17 (2026-06-15)
-------------------

-   FEATURE: Artifact update skill
    Add the `ase-meta-update` skill to update target artifact kinds from source artifact kinds
    (`ase-meta-update` skill).

0.9.16 (2026-06-15)
-------------------

-   BUGFIX: MCP startup revert
    Revert the MCP bridge startup change that broke the service (`ase-mcp.ts`).

0.9.15 (2026-06-15)
-------------------

-   IMPROVEMENT: Timestamp precision
    Be more precise when checking Created and updating Modified time (`ase-task-condense`,
    `ase-task-edit`, `ase-task-grill`, `ase-task-preflight`, `ase-task-reboot` skills).

-   IMPROVEMENT: Prefixed KV clearing
    Use the new prefix parameter to clear only relevant KV keys, and extend the analysis lists for
    additional indicators (`ase-code-analyze` skill).

-   BUGFIX: MCP bridge crash
    Avoid an MCP bridge crash before the reconnect machinery exists (`ase-mcp.ts`).

-   UPDATE: Agentic levels diagram
    Extend the agentic-levels diagram with knowledge and skill dimensions
    (`docs/agentic-levels.*`).

-   UPDATE: Documentation sync
    Update the documentation from the latest code status quo (`AGENTS.md`, `README.md`,
    `docs/usage-tool.md`).

0.9.14 (2026-06-15)
-------------------

-   IMPROVEMENT: Defensive plan rebooting
    Be even more defensive when rebooting the task plan in the `ase-task-reboot` skill.

-   IMPROVEMENT: Defensive task id handling
    Be even more defensive in the `ase-task-id` skill.

-   IMPROVEMENT: Stale approve markers
    Try harder to avoid stale Edit-auto-approve markers (`ase-code-lint`, `ase-docs-proofread`
    skills).

-   IMPROVEMENT: Chat argument parsing
    Be more precise on the argument parsing inside the `ase-meta-chat` agent.

-   IMPROVEMENT: Getopt precision
    Be more precise in `ase-getopt.md`.

-   BUGFIX: KV namespace prefix
    Introduce a KV namespace prefix so the analyze skills no longer wipe the shared per-project KV
    store, and clear stale issues when all problems are dropped (`ase-*-analyze`, `ase-kv.ts`).

-   BUGFIX: Multi-line diff hunks
    Correctly produce diff hunks for multi-line changes (`ase-code-lint`, `ase-docs-proofread`
    skills).

-   BUGFIX: Robust evaluation calculation
    Make the evaluation calculation more robust in the `ase-meta-evaluate` skill.

-   BUGFIX: Focal aspect rule conflict
    Avoid the self-contradictory size-2-cluster focal-aspect rule in the `ase-arch-analyze` skill.

-   BUGFIX: Limit implementation
    Make the `--limit` implementation more correct in the `ase-arch-discover` skill.

-   BUGFIX: Ambiguous CANCEL handling
    Unambiguously handle the CANCEL situation in the `ase-meta-brainstorm` skill.

-   BUGFIX: Negative bar lengths
    Clamp the bar/pad lengths to zero (`ase-skill.md`).

-   CLEANUP: Dead OTHER branches
    Remove the dead OTHER-response branches in the custom-dialog/`--no-other` skills
    (`ase-task-condense`, `-grill`, `-implement`, `-preflight`, `-reboot`).

0.9.13 (2026-06-15)
-------------------

-   IMPROVEMENT: Batch KV operation
    Speed up the processing via a batch KV operation in the `ase-arch-analyze` skill.

-   IMPROVEMENT: Fail-safe conditions
    Make the conditions more robust and fail-safe for edge cases (`ase-code-resolve`,
    `ase-code-insight`, `ase-task-grill`, `-implement`, `-preflight`, `-edit`).

-   IMPROVEMENT: Guarded plan reset
    Reset the task plan less easily via a regexp match in the `ase-task-edit` skill.

-   IMPROVEMENT: Created timestamp extraction
    Extract the created timestamp so it can be inserted later correctly in the `ase-task-condense`
    skill.

-   IMPROVEMENT: Alternative materialization
    Be more precise in the materialization of the alternatives in the `ase-meta-evaluate` skill.

-   IMPROVEMENT: Uniform bar length
    Make the bar-length calculation identical for head/foot and boxed, and clarify the
    step-id-to-task-id mapping (`ase-skill.md`).

-   IMPROVEMENT: Consensus count defined
    Define the number of consensus in the `ase-meta-quorum` skill.

-   IMPROVEMENT: Optional mitigation column
    Make the mitigation optional in the table of the `ase-meta-diff` skill.

-   IMPROVEMENT: Direct DONE handling
    Directly handle DONE as the next step instead of forwarding to `ase-task-edit`
    (`ase-code-{craft,refactor,resolve}` skills).

-   IMPROVEMENT: Idempotent reconnect trigger
    Make `triggerReconnect` idempotent (`ase-mcp.ts`).

-   IMPROVEMENT: Explicit color mode
    Honor an explicit `ASE_TERM_COLORS=none` even when running on a TTY (`ase-diagram.ts`).

-   BUGFIX: Publish procedure under Codex
    Fix the "npm start publish" procedure for Codex.

-   BUGFIX: All-negative warning defeated
    Fix the branch ordering that defeated the all-negative warning in the `ase-meta-evaluate` skill.

-   BUGFIX: Task id change guard
    Change the task id only if the MCP call succeeded in the `ase-task-id` skill.

-   BUGFIX: Equal task ids on rename
    Detect the special case where the old and new task ids are equal in the `ase-task-rename` skill.

-   BUGFIX: Empty argument expansion
    Quote `args` to avoid an empty-expansion breakage in the `ase-task-implement` skill.

-   BUGFIX: Placeholder definition order
    Define the placeholders before using them (`ase-code-lint`, `ase-docs-proofread` skills).

-   BUGFIX: XML tag syntax
    Fix the XML tags and tag syntax (`ase-skill.md`, `ase-getopt.md`).

-   BUGFIX: Token thousands tier
    Roll the `formatTokens` thousands tier over into the next unit (`ase-statusline.ts`).

-   BUGFIX: Token limit divisor
    Use the floored percentage as the divisor for the `%C` token limit (`ase-statusline.ts`).

-   BUGFIX: Persona value whitelisting
    Whitelist the `Persona.get` value against the known styles (`ase-persona.ts`).

-   BUGFIX: Hyphenated option choices
    Fix the getopt list-of-choices validation for hyphenated long options (`ase-getopt.ts`).

-   UPDATE: Workflow diagram wording
    Update the wording in the workflow diagram (`docs/workflow.*`).

-   CLEANUP: Artifact format references
    Clarify the superseding, mismatch, uniqueness, and use-case references in the artifact-set
    formats (`ase-format-arch.md`, `ase-format-spec.md`, `ase-format-meta.md`).

-   CLEANUP: Unused tool declaration
    Remove an unused tool declaration (`ase-code-explain`, `ase-code-insight` skills).

-   CLEANUP: Grill control structure
    Clean up the control structure in the `ase-task-grill` skill.

-   CLEANUP: Decision matrix calculations
    Clean up the decision matrix calculations (`ase-skills.ts`).

-   CLEANUP: Duplicated default value
    Use the same default as in the option (`ase.ts`).

-   CLEANUP: Stray step-end tags
    Remove the stray step-end tags and final cleanups in the `ase-meta-compat` skill, adjust the
    symbol (`ase-compat.ts`).

-   CLEANUP: Dialog wording precision
    Be more precise in the wording (`ase-dialog.md`).

-   CLEANUP: Codex plugin manifest commit
    Also commit the Codex `plugin.json` and resolve the related conflicts (`etc/stx.conf`).

0.9.12 (2026-06-14)
-------------------

-   FEATURE: OpenAI Codex CLI support
    Add support for the OpenAI Codex CLI.

-   FEATURE: Compatibility self-test skill
    Provide the `ase-meta-compat` skill to self-test the agent/LLM compatibility to ASE
    (`ase-compat.ts`).

-   IMPROVEMENT: Robust stdio handling
    Improve the reading/writing to stdin to be more robust and Codex-ready (`ase-hook.ts`).

-   IMPROVEMENT: Codex compatibility table
    Add an OpenAI Codex compatibility table and more models to the README (`README.md`).

-   IMPROVEMENT: Workflow diagram update
    Update the workflow diagram for the compat skill (`docs/workflow.*`).

-   CLEANUP: Colon-free dialog wording
    Avoid colons to not confuse the parsing and align the dialog wording
    (`ase-code-{craft,refactor,resolve}`, `ase-task-grill`).

0.9.11 (2026-06-14)
-------------------

-   IMPROVEMENT: Help option across skills
    Support the `-h`/`--help` option via getopt across many skills (`ase-arch-analyze`,
    `ase-code-*`, `ase-meta-*`, `ase-task-*`).

-   IMPROVEMENT: Custom dialog in grilling
    Use `custom-dialog` and improve the timestamp handling in the `ase-task-grill` skill.

-   IMPROVEMENT: Flexible answer count
    Do not hard-code to 4 answers in the `ase-meta-brainstorm` skill.

-   IMPROVEMENT: Next step precision
    Be more precise on `-n`/EDIT in the `ase-code-{craft,refactor,resolve}` skills.

-   IMPROVEMENT: OTHER handler improvement
    Improve the OTHER handler in the `ase-code-lint` and `ase-docs-proofread` skills.

-   IMPROVEMENT: No-quorum case
    Handle the no-foreign-LLMs (no-quorum) case in the `ase-meta-quorum` skill.

-   IMPROVEMENT: Task id validation
    Validate the task ids in the `ase-task-rename` skill.

-   IMPROVEMENT: Missing version header
    Allow a missing top-level header of the next version in the `ase-meta-changelog` skill.

-   IMPROVEMENT: Bullet-proof task handling
    Be more precise and bullet-proof in the `ase-task-id` and `ase-code-analyze` skills.

-   BUGFIX: KV lookup validation
    Validate the kv lookup before switching the session task in the `ase-code-resolve` skill.

-   BUGFIX: Minimum item count surfaced
    Surface the minimum count of highest-ranked items in the `ase-meta-diaboli` and
    `ase-meta-steelman` skills.

-   BUGFIX: Check evaluation order
    Evaluate the all-negative check before the small-distance check in the `ase-meta-evaluate`
    skill.

-   BUGFIX: Intent group line count
    Fix the intent-group line-count reference in the `ase-meta-diff` skill.

-   BUGFIX: Step numbering
    Fix the step numbering in the `ase-arch-discover` skill.

-   CLEANUP: Reboot control structure
    Clean up the control structure in the `ase-task-reboot` skill.

0.9.10 (2026-06-14)
-------------------

-   FEATURE: Free-text dialog distinction
    Distinguish dialogs that allow free-text instructions from those that do not (`ase-dialog.md`,
    many skills).

-   IMPROVEMENT: Own dialog suppressed
    Force the agent harness harder to no longer use its own user dialog and suppress the
    end-of-skill summaries (many skills, `ase-skill.md`).

-   IMPROVEMENT: Custom dialog improvement
    Improve `custom-dialog`, disambiguate the internal step cross-references, and restrict to 2-9
    options (`ase-dialog.md`).

-   IMPROVEMENT: Box and banner rendering
    Improve the box rendering and render the ASE banner in black (`ase-skill.md`).

-   IMPROVEMENT: Approach rendering
    Improve the rendering of the approaches in the `ase-code-{craft,refactor,resolve}` skills.

-   IMPROVEMENT: Copilot web search tool
    Support Copilot's `web_search` tool in the `ase-meta-search` skill.

-   IMPROVEMENT: More Bash commands allowed
    Allow more Bash commands for the `ase-code-insight` skill itself.

-   IMPROVEMENT: Placeholder namespace conflicts
    Avoid placeholder namespace conflicts in the `ase-meta-brainstorm` skill.

-   IMPROVEMENT: Unreached minimum rank
    Detect when the minimum rank is not reached at all in the `ase-meta-brainstorm` skill.

-   BUGFIX: Chosen candidate binding
    Bind the `chosen-k` placeholder to the chosen candidate index in the `ase-meta-why` skill.

-   BUGFIX: Agent name conflicts
    Avoid Agent name conflicts in the `ase-code-lint` and `ase-docs-proofread` skills.

-   BUGFIX: Cross-reference targets
    Fix the cross-reference targets in `ase-format-arch.md`.

-   BUGFIX: Step marker
    Fix the step marker in the `ase-arch-discover` skill.

-   BUGFIX: Missing end tag
    Fix the end tag in the `ase-code-{craft,refactor,resolve}` skills.

-   BUGFIX: Proofread results
    Fix the proofread results in the `ase-meta-diaboli` and `ase-meta-diff` skills.

-   CLEANUP: Specification format cleanup
    Clean up the Specification format (`ase-format-spec.md`).

-   CLEANUP: Local getopt parsing
    Clean up the local getopt parsing in `ase-getopt.md`.

-   CLEANUP: Dialog processing
    Clean up the dialog processing in `ase-dialog.md`.

-   CLEANUP: Syntax alignment
    Align the syntax with the other skills in the `ase-meta-brainstorm` skill.

0.9.9 (2026-06-13)
------------------

-   FEATURE: Custom dialog construct
    Add a focus-mode-capable `custom-dialog` construct (non-`AskUserQuestion`) for intermediate
    questions (`ase-dialog.md`).

-   IMPROVEMENT: Skill dialog migration
    Migrate the skills to `custom-dialog` for Claude Code focus-mode support (task-*, code-*,
    docs-proofread, meta-brainstorm).

-   IMPROVEMENT: Flow and step mechanism
    Migrate the `ase-code-{craft,refactor,resolve}` skills to the `<flow>`/`<step>` mechanism.

-   IMPROVEMENT: Ordered discovery steps
    Make the steps ordered and use `custom-dialog` in the `ase-arch-discover` skill.

-   IMPROVEMENT: Edit tool auto-approval
    Support the auto-approval of the `Edit` tool for some skills (`ase-hook.ts`).

-   IMPROVEMENT: Render helpers
    Add numbered-key and box-drawing/padding render helpers (`ase-skill.md`).

-   IMPROVEMENT: Option parsing pressure
    Strengthen the local option-parsing optimization pressure (`ase-getopt.md`).

-   IMPROVEMENT: Double-backtick code spans
    Support double-backtick code spans with escaped backticks (`ase-markdown.ts`).

-   IMPROVEMENT: Statusline line breaking
    Allow the statusline chunks to line-break within color spans (`ase-statusline.ts`).

-   IMPROVEMENT: Manpage hyperlinks
    Add hyperlinks to all skill `help.md` files.

-   IMPROVEMENT: Changed service port
    Handle restarts where the service port could have changed (`ase-service.ts`).

-   IMPROVEMENT: Symmetric glob enforcement
    Enforce the `project.artifact.task.files` glob symmetrically across all task operations
    (`ase-task.ts`).

-   IMPROVEMENT: Quiet path failure handling
    Follow the non-quiet failure handling in the quiet path on the final attempt in `ase setup`
    (`ase-setup.ts`).

-   BUGFIX: Uncleanable skill marker
    Do not set `agent.skill` from hooks as it cannot be reliably cleared again (`ase-hook.ts`).

-   BUGFIX: Diagram conflicts focus mode
    Remove the optional diagram from the `ase-code-*` skills as it conflicts with focus mode.

-   BUGFIX: Verbatim argument slicing
    Fix the mis-slicing of the verbatim trailing-arg string for value-consuming options
    (`ase-getopt.ts`).

-   BUGFIX: Robust MCP shutdown
    Make the MCP HTTP close/shutdown/reconnect handling more robust (`ase-mcp.ts`).

-   BUGFIX: Rank collapse to zero
    Prevent `computeRank` from collapsing to zero on genuine `0` or unavailable metrics
    (`ase-skills.ts`).

-   BUGFIX: Regexp and comment format
    Fix the regexp and comment format in `ase-task.ts`.

-   BUGFIX: Grammar problems
    Fix the grammar in the `ase-meta-brainstorm` and `ase-meta-diff` skills.

-   UPDATE: Dependency upgrade
    Upgrade NPM dependencies.

-   REFACTOR: Setup code shrinking
    Factor out similar code to shrink `ase-setup.ts`.

-   REFACTOR: Host variable usage
    Use the `HOST` variable for alignment and improve the portability (`ase-service.ts`,
    `ase-hook.ts`).

-   CLEANUP: Skill style alignment
    Align the skill style and wording across `ase-code-*`, dialog, and meta files.

0.9.8 (2026-06-12)
------------------

-   FEATURE: Else control constructs
    Add the `<elseif>`/`<else>` control constructs and improve the control flow (`ase-control.md`).

-   IMPROVEMENT: Fewer task load round-trips
    Avoid redundant `ase_task_load` round-trips in the skill hand-offs via the internal
    `--int-reuse-task` option.

-   IMPROVEMENT: Hidden internal options
    Hide the internal `--int-*` options from the `ase_getopt` usage help and `info` rendering.

-   IMPROVEMENT: Parallel task creation
    Speed up the task-list processing via a parallel `TaskCreate` plus an explicit `TaskUpdate`
    ordering.

-   IMPROVEMENT: More implicit triggering
    Let the `ase-code-{craft,refactor,resolve}` skills trigger more often implicitly.

-   IMPROVEMENT: Icon-prefixed field matching
    Match the task plan `Modified:` field via its icon prefix for a more precise detection.

-   IMPROVEMENT: Underscores in task ids
    Allow underscores in the task identifiers (`ase-task.ts`).

-   IMPROVEMENT: Meta skill precision
    Improve the control flow and precision in the `ase-meta-{why,steelman,review,quorum}` skills.

-   IMPROVEMENT: Aligned code skill outputs
    Align the outputs across the `ase-code-{craft,resolve}` skills.

-   BUGFIX: Format rewriting on save
    Do not rewrite the Markdown task format on save, only on load (`ase-task.ts`).

-   BUGFIX: Underscore task listing
    List tasks with underscores in the name correctly (`ase-task.ts`).

-   BUGFIX: Tool name prefix in results
    Do not prefix the result with the tool name to avoid skill error-handling confusion
    (`ase-task.ts`).

-   BUGFIX: OTHER dialog case
    Handle the OTHER user-dialog case in the `ase-task-{grill,implement,preflight,reboot,condense}`
    skills.

-   BUGFIX: Timestamp handling
    Fix the timestamp handling in the `ase-task-{reboot,grill}` skills.

-   BUGFIX: Unchanged plan reuse
    Reuse the plan only if it was really changed in the `ase-task-edit` skill.

-   BUGFIX: Task id on rename
    Set `ase-task-id` only if a rename actually happened in the `ase-task-rename` skill.

-   BUGFIX: Full option documentation
    Fix the `--full` option docs and header name in the `ase-task-view` help.

-   BUGFIX: Next step and id handling
    Handle `-n EDIT` and fix the id handling in the `ase-code-{craft,refactor,resolve}` skills.

-   BUGFIX: Colons in Agent names
    Avoid colons in the Agent names in the `ase-code-explain` skill.

-   BUGFIX: Blank line counting
    Do not count blank lines in the `ase-code-insight` skill.

-   BUGFIX: Wrong skill name in call
    Fix the skill name in the MCP tool call in the `ase-code-lint` skill.

-   BUGFIX: Unified diff context
    Fix the unified-diff context information in the `ase-code-lint` and `ase-docs-proofread` skills.

-   BUGFIX: Off-by-one error
    Fix an off-by-one error in the `ase-docs-proofread` agent.

-   BUGFIX: Duplicate Agent names
    Use unique Agent names in the `ase-meta-search` skill.

-   BUGFIX: Option value validation
    Fix the option value validation in the `ase-meta-quorum` skill.

-   BUGFIX: Division by zero
    Guard a zero best-rating before dividing in the `ase-meta-evaluate` percentage calculation.

-   BUGFIX: Small-distance branch
    Fix the small-distance branch case in the `ase-meta-evaluate` skill.

-   BUGFIX: Answer starvation
    Handle the `OTHER:`/`ERROR:` results in `ase-meta-brainstorm` and avoid an answer starvation.

-   BUGFIX: Help and table alignment
    Align the `ase-meta-diff` help with its table rendering and add the missing close-tag.

-   BUGFIX: Unknown technology stacks
    Error on unknown technology stacks in the `ase-arch-discover` skill.

-   BUGFIX: Maven URL usage
    Fix the Maven URL usage and name references in the `ase-arch-discover` skill.

-   BUGFIX: Limit clamping
    Clamp `--limit` correctly in the `ase-docs-distill` skill.

-   UPDATE: Workflow diagram refresh
    Refresh the agentic-levels workflow diagram (Graffle/SVG/PDF).

-   REFACTOR: Newer control constructs
    Adopt the newer `<elseif>`/`<else>` control constructs across all skills.

-   CLEANUP: Newer task plan format
    Adjust the skills for the newer task plan format and fix minor wording/types.

-   CLEANUP: Consistent glob patterns
    Consistently use the space-glob pattern variant in the `ase-arch-analyze` and `ase-meta-diff`
    skills.

-   CLEANUP: Not-implemented RIPPLE info
    Remove the not-implemented RIPPLE information from the `ase-meta-diff` help.

-   CLEANUP: Extra output removed
    Remove the extra output in the `ase-arch-analyze` skill.

-   CLEANUP: Skill and docs cleanup
    Clean up the `ase-code-analyze`, `ase-task-delete`, and `ase-task-edit` skills and docs.

-   UPDATE: Dependency upgrade
    Upgrade NPM dependencies.

0.9.7 (2026-06-10)
------------------

-   FEATURE: Markdown preparation tool
    Add the `ase_markdown_prepare` MCP tool and the `Markdown.prepare()` helper to improve the
    Markdown rendering.

-   FEATURE: Full task view option
    Add the option `--full`/`-f` to `ase-task-view` to not truncate the IMPLEMENTATION DRAFT
    sections by default.

-   IMPROVEMENT: Fenced blocks kept as-is
    Keep the fenced code blocks as-is in `Markdown.prepare()`.

-   IMPROVEMENT: Approach rendering
    Improve the rendering of the approaches in the `ase-code-{craft,refactor,resolve}` skills.

-   IMPROVEMENT: Stronger grilling skill
    Strengthen and clarify the `ase-task-grill` skill.

-   REFACTOR: Implicit Markdown preparation
    Apply `Markdown.prepare()` implicitly in `ase_task_{load,save}`.

-   REFACTOR: Skills adjusted for rendering
    Adjust all skills for the improved task rendering.

-   UPDATE: Dependency upgrade
    Upgrade NPM dependencies.

0.9.6 (2026-06-08)
------------------

-   FEATURE: Artifact name tool
    Add the `ase_artifact_name(kind, name)` MCP tool and the
    `ase artifact name --kind <kind> <name>` CLI to create artifact filenames.

-   FEATURE: Artifact list tool
    Add the `ase_artifact_list(kind)` MCP tool and the `ase artifact list --kind` CLI to resolve
    artifact kinds to project files.

-   FEATURE: Config delete sub-command
    Add the missing `ase config delete` CLI sub-command to delete a configuration key.

-   FEATURE: Artifact configuration variables
    Add the `project.artifact.{spec,arch,code,docs,infr}.{basedir,files}` config variables.

-   REFACTOR: Task storage layout
    Add the `project.artifact.task.{basedir,files}` config variables and store tasks as
    `<basedir>/TASK-<id>.md` files.

-   CLEANUP: Legacy task migration
    Add an automatic migration of legacy `<basedir>/<id>/plan.md` task files to
    `<basedir>/TASK-<id>.md`.

-   CLEANUP: Plan format file renamed
    Rename `plugin/meta/ase-format-plan.md` to `plugin/meta/ase-format-task.md`.

0.9.5 (2026-06-07)
------------------

-   FEATURE: Brainstorm internals options
    Add the `--max-clarify`, `--min-rank`, and `--max-shortlist` options to `ase-meta-brainstorm` to
    control its internals.

-   FEATURE: Five-Whys width option
    Add a `--width`/`-w` option to `ase-meta-why` to weigh several candidate sub-causes per level
    and backtrack.

-   FEATURE: Quorum model selection
    Add a `--models`/`-m` model-selection option to `ase-meta-quorum` to choose which foreign LLMs
    are queried.

-   FEATURE: Search backend selection
    Add a `--services`/`-s` backend-selection option to `ase-meta-search` to choose which search
    services are queried.

-   FEATURE: Discovery result cap
    Add a `--limit`/`-l=12` option to `ase-arch-discover` to make the component discovery search and
    result cap user-controlled.

-   BUGFIX: Agent name validity
    Ensure that the "name" field of "Agent" calls is a valid string.

0.9.4 (2026-06-07)
------------------

-   FEATURE: Review severity floor
    Add a `--severity`/`-S` severity-floor option to `ase-meta-review` to suppress sub-threshold
    findings.

-   FEATURE: Lint and analyze severity floor
    Add a `--severity`/`-S` severity-floor option to `ase-code-lint` and `ase-code-analyze` to
    suppress sub-threshold findings.

-   FEATURE: Additional analyze lenses
    Add the `--performance`/`-p` and `--security`/`-s` lens options to `ase-code-analyze` for
    additional analyze lenses.

-   FEATURE: Tunable Five-Whys depth
    Add a `--depth`/`-d` option to `ase-meta-why` to make the Five-Whys chain length tunable.

-   FEATURE: Brainstorm idea count
    Add a `--count`/`-c=12` option to `ase-meta-brainstorm` controlling the minimum number of
    candidate ideas in the diverge phase.

-   FEATURE: Steelman fortification rounds
    Add a `--rounds`/`-r` option to `ase-meta-steelman` for iterative fortification rounds.

-   FEATURE: Thesis count option
    Add a `--count`/`-c=10` option to `ase-meta-diaboli` and `ase-meta-steelman` for the number of
    anti-theses/pro-theses surfaced.

-   FEATURE: Project statistics target
    Add a `tokei` build target for project statistics in `etc/stx.conf`.

-   IMPROVEMENT: Flow and step control structures
    Refactor `ase-meta-diaboli` and `ase-meta-steelman` to use flow/step control structures.

-   IMPROVEMENT: Non-exhaustive analysis hints
    Clarify that the analysis hints are non-exhaustive indicators in `ase-code-analyze`.

-   UPDATE: Sibling project link
    Link to the sibling project `bash-authorize` and bump the Artifact Formats progress in the
    README.

-   CLEANUP: Proofread fixes
    Apply the proofread fixes in the `ase-docs-distill`, `ase-meta-brainstorm`, and `ase-task-grill`
    skills.

0.9.3 (2026-06-06)
------------------

-   FEATURE: Document distilling skill
    Add the `ase-docs-distill` skill for distilling an importance-ranked list of key points of
    documents.

-   FEATURE: Steelman skill
    Add the `ase-meta-steelman` skill for constructing the strongest possible case for a thesis.

-   FEATURE: Change review skill
    Add the `ase-meta-review` skill for a holistic, human-reviewer-style critique of staged Git
    changes.

-   FEATURE: Diff coherence option
    Add a `--coherence` option to `ase-meta-diff` to reconstruct the single intended change and flag
    hunks that do not serve it.

-   FEATURE: Markdown linting
    Add ESLint-based Markdown linting and fix all Markdown files accordingly.

-   IMPROVEMENT: Conditional steps
    Add support for conditional steps in the skill control flow (`ase-control.md`).

-   IMPROVEMENT: Bolder brainstorming
    Constrain `ase-meta-brainstorm` to fewer clarifications and a bolder statement.

-   BUGFIX: Numeric rate-limit timestamp
    Accept a numeric Unix timestamp for the rate-limit `resets_at` in `ase-statusline.ts`.

-   UPDATE: Workflow diagram refresh
    Refresh and improve the workflow diagram (Graffle/SVG/PDF).

-   UPDATE: Documentation sync
    Update the documentation to reflect the current code state (`AGENTS.md`, README, usage docs).

-   UPDATE: Dependency upgrade
    Upgrade NPM dependencies.

-   CLEANUP: Linter warnings
    Silence the linter and markdownlint warnings.

0.9.2 (2026-06-05)
------------------

-   FEATURE: New specification artifacts
    Add the State Model, Glossary, and Business Rules artifacts to the Specification format
    (`ase-format-spec.md`).

-   FEATURE: Package update target
    Add an `upd` build target for updating the package.json files in `etc/stx.conf`.

-   IMPROVEMENT: Cross-reference information
    Improve the Specification format rendering and add cross-reference information across the
    SPEC/ARCH format definitions.

-   IMPROVEMENT: Filename and slug conventions
    Add a sequence-number filename prefix, Pascal-cased slugs, and numbered Artifact lists to the
    SPEC/ARCH formats.

-   IMPROVEMENT: Architecture format alignment
    Align the `ase-format-arch.md` formatting and conventions with the newer SPEC format.

-   CLEANUP: ADR format merged
    Merge `ase-format-adr.md` into the newer `ase-format-arch.md`.

-   CLEANUP: Consistent format spacing
    Enforce consistent line-breaking, blank lines, and spacing in the format definitions.

0.9.1 (2026-06-05)
------------------

-   FEATURE: Task plan condensing skill
    Add the new `ase-task-condense` skill for condensing task plan texts (telegrapher-like,
    semantics-preserving).

-   FEATURE: Addon MCP auto-approval
    Auto-approve the addon MCP (chat-*/search-*) tool invocations in the pre-tool-use hook
    (`ase-hook.ts`).

-   FEATURE: Specification format definitions
    Provide the first cut for the Specification and Architecture format definitions.

-   IMPROVEMENT: README wording
    Refine the README wording on result quality and feature-status notices.

-   IMPROVEMENT: GRILL replaces REFINE
    Replace the explicit REFINE option with the more useful GRILL option in `ase-task-edit`.

-   IMPROVEMENT: Concise approach output
    Make the approach output more concise in the `ase-code-{craft,refactor,resolve}` skills.

-   UPDATE: Workflow diagram refresh
    Refresh the workflow diagram for the `ase-task-condense` skill (Graffle/SVG/PDF).

-   CLEANUP: README admonition
    Change the README status notice admonition from CAUTION to NOTE.

-   CLEANUP: Proofreading typos
    Fix the proofreading typos in the `ase-meta-brainstorm` and `ase-task-grill` skills.

0.9.0 (2026-06-03)
------------------

-   REFACTOR: Idempotent reconnect handling
    Consolidate the MCP bridge reconnect handling into an idempotent `triggerReconnect` helper in
    `ase-mcp.ts`.

-   CLEANUP: Bridge code simplification
    Simplify the `runBridge` return handling and the `loadContext` identity loading in `ase-mcp.ts`.

-   UPDATE: Dependency upgrade
    Upgrade NPM dependencies.

0.0.62 (2026-06-03)
-------------------

-   IMPROVEMENT: New skill documented
    Document the new `ase-meta-brainstorm` skill and the `ase-format-adr.md` ADR conventions
    (`AGENTS.md`, README, `usage-plugin.md`).

-   IMPROVEMENT: Lint reference rendering
    Improve the `ase-code-lint` skill with `file:line` references and an optical WHAT/WHY
    separation.

-   REFACTOR: ANSI scanning factored out
    Factor out the ANSI-sequence scanning and reduce the redundancy in `ase-diagram.ts`.

-   CLEANUP: Changes skill renamed
    Rename `ase-meta-changes` to `ase-meta-changelog` to reduce the confusion with `ase-meta-diff`.

-   CLEANUP: Tool code simplification
    Simplify the `ase-diagram.ts` and `ase-statusline.ts` code.

-   CLEANUP: Persona tool alignment
    Align the `ase-persona` MCP tool description and session-id validation with the skill.

-   CLEANUP: README table layout
    Adjust the README skill-table layout to balance the columns.

-   CLEANUP: Vendor name spelling
    Fix the vendor name "GitHub" in the README.

0.0.61 (2026-06-03)
-------------------

-   FEATURE: Staged change summary skill
    Add the new `ase-meta-diff` skill summarizing staged Git changes as intents with optional risks
    and blast radius.

-   FEATURE: Brainstorming skill
    Add the new `ase-meta-brainstorm` skill for finding ideas with a single-diamond
    (diverge/converge) method.

-   IMPROVEMENT: Central output templates
    Centrally provide the output templates in `ase-skill.md` and adopt them across the skills.

-   IMPROVEMENT: Aligned intent tables
    Rework the `ase-meta-diff` intent report into two aligned Markdown tables.

-   IMPROVEMENT: New skill documented
    Document the new `ase-meta-diff` skill (`AGENTS.md`, README, `usage-plugin.md`).

-   UPDATE: Workflow diagram refresh
    Refresh the workflow diagram for the new `ase-meta-diff` skill (Graffle/SVG/PDF).

-   CLEANUP: Bullet entity replacement
    Replace the sometimes not expanded HTML entities for the colored bullets with XML placeholders
    of direct Unicode characters.

-   CLEANUP: Linter warnings
    Silence the linter and markdownlint warnings.

0.0.60 (2026-05-31)
-------------------

-   IMPROVEMENT: Quick option alias
    Add a `-Q`/`--quick` option as an alias for `-a -d -n IMPLEMENT,DELETE` in the
    `ase-code-{craft,refactor,resolve}` skills.

-   BUGFIX: Task deletion from skills
    Allow once again the `ase-task-delete` skill to be called from other skills.

0.0.59 (2026-05-31)
-------------------

-   FEATURE: ADR format definition
    Add a (still unused) ADR format definition in `plugin/meta/ase-format-adr.md`.

-   IMPROVEMENT: Next step token lists
    Let `-n`/`--next` in the code and task skills accept a comma-separated chronological list of
    tokens.

-   IMPROVEMENT: Task grilling skill
    Add the new `ase-task-grill` skill for challenging the task aspects.

-   IMPROVEMENT: Devil's Advocate skill
    Add the new `ase-meta-diaboli` skill for playing Devil's Advocate (Advocatus Diaboli).

-   IMPROVEMENT: Higher effort levels
    Increase the "effort" level in various skills to improve the precise operation.

-   IMPROVEMENT: README rework
    Substantially rework the README (skill mix, sample-session GIF/video, section sorting,
    rendering).

-   IMPROVEMENT: New skills documented
    Document the `ase-task-grill` and `ase-meta-diaboli` skills (`AGENTS.md`, README,
    `usage-plugin.md`, help).

-   BUGFIX: Automatic getopt invocation
    Prevent the `ase-getopt` skill from being automatically called by the model.

-   UPDATE: Workflow diagram refresh
    Refresh the workflow diagram for the diaboli/grill skills (Graffle/SVG/PDF).

-   CLEANUP: Why skill style alignment
    Align the `ase-meta-why` skill style to the other skills.

-   CLEANUP: Plan format file renamed
    Rename `plugin/meta/ase-plan.md` to `plugin/meta/ase-format-plan.md`.

0.0.58 (2026-05-29)
-------------------

-   IMPROVEMENT: ChangeLog files considered
    Let `ase-code-{craft,resolve,refactor}` and `ase-task-edit` also take `CHANGELOG.md` files into
    account.

-   IMPROVEMENT: Dry option introduced
    Introduce a `-d`/`--dry` option to the `ase-code-{craft,resolve,refactor}` and `ase-task-edit`
    skills for skipping the verifications.

-   IMPROVEMENT: Faster option parsing
    Speed up the option parsing by skipping the MCP tool use when the arguments do not start with
    any option.

-   IMPROVEMENT: Edit skill shrinking
    Reduce the `ase-task-edit` skill by 2K by factoring out equal text blocks into `<define>`.

-   IMPROVEMENT: README readability rework
    Substantially rework the README for readability (rewording, three-column layout, full-width
    usage, motivation section, skill links and updated skill list).

-   UPDATE: Diagram refresh
    Refresh the building-blocks, agentic-levels, and workflow diagrams (Graffle/SVG/PDF).

-   CLEANUP: Markdownlint spacing
    Ignore extra spaces in `plugin/etc/markdownlint.yaml`.

0.0.57 (2026-05-28)
-------------------

-   FEATURE: Help option infrastructure
    Add the `--help`/`-h` option infrastructure with per-skill `help.md` files for all skills.

-   IMPROVEMENT: Direct step transitions
    Speed up the `ase-code-{craft,refactor,resolve}` skills by going directly to
    implementation/preflight if requested.

-   IMPROVEMENT: Help option announced
    Announce the `--help`/`-h` option in the argument-hint and frontmatter across all skills.

-   IMPROVEMENT: Option separator
    Use a space as the option separator in the argument-hint across the skills.

-   IMPROVEMENT: Objective tags
    Wrap all skill objectives in an `<objective>` XML tag and add the missing objective blocks.

-   CLEANUP: Role information removed
    Remove the `<role/>` information from all skills as it makes no real effect for the skills.

-   CLEANUP: H1 headers removed
    Remove all H1 headers from all skills as they make no real effect for the skills.

-   CLEANUP: Options in argument hint
    Show the skill options also in the frontmatter "argument-hint".

-   CLEANUP: Meta file cleanups
    Small cleanups to `ase-constitution.md`, `ase-skill.md`, and `ase-getopt.md`.

0.0.56 (2026-05-28)
-------------------

-   IMPROVEMENT: Task id validation
    Validate the task `id` parameter in the `ase-task-{delete,implement,preflight,reboot,view}`
    skills.

-   IMPROVEMENT: Quoted string parameters
    Properly quote the string parameters in the MCP tool calls across multiple skills and
    `ase-getopt.md`.

-   IMPROVEMENT: Error response handling
    Handle the error responses in the `ase-task-{implement,preflight,reboot}` skills.

-   IMPROVEMENT: Edit skill refinement
    Refine the `ase-task-edit` skill (clearer questions, looping, OTHER option on the plan dialog,
    inherited session id, precision).

-   IMPROVEMENT: Robust expand construct
    Make the `<expand>` control construct more robust in `ase-control.md`.

-   BUGFIX: WHY-only case
    Handle the WHY-only case in the `ase-task-reboot` skill.

-   BUGFIX: Transposed decision matrix
    Fix the transposed decision matrix evaluation in the `ase-meta-evaluate` skill.

-   BUGFIX: Search server references
    Fix the references to the search MCP servers in the `ase-meta-search` agent.

-   BUGFIX: Destructuring information
    Fix the destructuring information in the `ase-arch-discover` skill.

-   BUGFIX: Wrong placeholder reference
    Fix a wrong placeholder reference in `ase-dialog.md`.

-   BUGFIX: Typo
    Fix a typo in the `ase-task-edit` skill.

0.0.55 (2026-05-27)
-------------------

-   IMPROVEMENT: Single-character task ids
    Support also single-character task ids in the `ase-code-craft` and `ase-code-resolve` skills.

-   IMPROVEMENT: Missing quorum entries
    Add the missing entries to the `ase-meta-quorum` skill.

-   IMPROVEMENT: Doubled config reading
    Avoid reading the config twice in `ase-hook`.

-   BUGFIX: Warning results honored
    Honor also `WARNING:` results in the `ase-task-delete` and `ase-task-view` skills.

-   CLEANUP: Setup redundancies
    Simplify the code by eliminating the redundancies in `ase-setup`.

-   CLEANUP: Config and diagram cleanup
    Clean up the code in `ase-config` and `ase-diagram`.

-   CLEANUP: Typos
    Fix the typos in the `ase-meta-changes` skill.

0.0.54 (2026-05-26)
-------------------

-   IMPROVEMENT: Staged changes consulted
    Rework the `ase-meta-changes` skill to also consult the staged Git changes.

-   IMPROVEMENT: Faster tail reading
    Optimize the tail-reading performance in `ase-service`.

-   IMPROVEMENT: Consistent result prefixes
    Use consistent `ase_task_*` result message prefixes in `ase-task`.

-   BUGFIX: Tool value validation
    Validate the `--tool` value from `ASE_TOOL` in `ase-setup` and `ase-statusline`.

-   UPDATE: Reasoning effort adjusted
    Adjust the reasoning effort in several `ase-arch/code/meta/task` skills.

-   CLEANUP: Obsolete lint commands
    Remove the obsolete `ase-code-lint:xxx` commands.

-   CLEANUP: Spelling
    Fix the spelling in the `ase-meta-quorum` and `ase-meta-search` skills.

0.0.53 (2026-05-26)
-------------------

-   REFACTOR: MCP tool prefixing
    Prefix all MCP tools with `ase_` -- technically not necessary, but a more precise matching
    becomes possible.

-   BUGFIX: Wrong parameter name
    Fix a parameter name in the `ase-meta-chat` agent.

-   BUGFIX: Malformed tools field
    Fix the malformed "tools" field in the frontmatter of `ase-meta-search`.

0.0.52 (2026-05-25)
-------------------

-   IMPROVEMENT: Level marking in output
    Mark the level in the verbose outputs of the STX build tasks.

-   UPDATE: Dependency upgrade
    Upgrade NPM dependencies.

-   CLEANUP: Build task cleanup
    Clean up the STX build tasks in `etc/stx.conf`.

-   CLEANUP: README cleanup
    Clean up `README.md`.

0.0.51 (2026-05-25)
-------------------

-   IMPROVEMENT: Foreign MCP management
    Add an `ase setup mcp list|activate|deactivate` tool for managing the foreign MCP servers.

-   IMPROVEMENT: More foreign LLMs
    Add the Z.AI GLM and Alibaba Qwen LLMs to `ase-meta-quorum` and `ase-meta-chat`.

-   IMPROVEMENT: Higher diagram effort
    Raise the effort to high in the `ase-meta-diagram` agent for a more precise instruction
    following.

-   BUGFIX: Key sanitization
    Sanitize the keys in the `ase setup mcp` output.

-   UPDATE: README references
    Add references to the README.

-   REFACTOR: Unified query tool
    Rework the `ase-meta-chat` agent for the unified `query` MCP tool.

-   CLEANUP: Search skill restructuring
    Clean up and restructure the `ase-meta-search` skill and agent.

-   CLEANUP: Environment files ignored
    Ignore `.env` files in `.gitignore` and `.npmignore`.

0.0.50 (2026-05-25)
-------------------

-   IMPROVEMENT: Agent usage guidance
    Improve the agent-usage guidance in the `ase-meta-quorum` skill.

-   IMPROVEMENT: Search skill restructuring
    Clean up and restructure the `ase-meta-search` skill.

-   IMPROVEMENT: USP overview regrouped
    Regroup the USP overview in the README.

-   BUGFIX: Obsolete parameter references
    Fix the obsolete-parameter references in `ase-statusline`.

-   BUGFIX: Stale task id clobbering
    Re-read the config before write to avoid clobbering a stale task id in `ase-hook`.

-   CLEANUP: Namespaced agent references
    Use namespaced agent references in the `ase-code-lint` and `ase-docs-proofread` skills.

-   CLEANUP: Quorum and chat cleanup
    Clean up the `ase-meta-quorum` skill and remove a blank line in the `ase-meta-chat` agent.

-   CLEANUP: Obsolete skill file
    Remove the obsolete `ase-meta-diagram` skill file.

-   CLEANUP: Punctuation and spelling
    Fix the punctuation and spellings in the README and docs.

-   CLEANUP: Workflow diagram update
    Update the workflow diagram.

-   REFACTOR: Chat logic moved to agent
    Move the logic from the `ase-meta-chat` skill to the corresponding agent.

-   REFACTOR: Diagram skill to sub-agent
    Convert the `ase-meta-diagram` skill into a sub-agent and route all callers through the `Agent`
    tool.

0.0.49 (2026-05-24)
-------------------

-   IMPROVEMENT: Lint skill reimplementation
    Reimplement the `ase-code-lint` skill based on the `ase-docs-proofread` agent-based skill
    mechanics.

-   IMPROVEMENT: Task rename support
    Add the `ase-task-rename` skill, MCP tool, and CLI command.

-   IMPROVEMENT: Usage label suffix
    Append a `-usage` suffix to the weekly/session usage labels in `ase-statusline`.

-   BUGFIX: Getopt argument parsing
    Fix the argument parsing in the `getopt` MCP tool.

-   BUGFIX: Lint before version bump
    Always lint before the version bump on the "npm start publish" procedure.

-   BUGFIX: Service stop protection
    Protect the service stop and remove the event listeners later in `ase-service`.

-   CLEANUP: Hardened JSON parsing
    Harden the JSON parsing and refactor the redundant code in `ase-hook`.

-   CLEANUP: Tool code cleanup
    Clean up the code across `ase-mcp`, `ase-statusline`, `ase-task`, and `ase-config`.

-   CLEANUP: Workflow diagram update
    Update the workflow diagram to reflect the recent changes.

-   CLEANUP: Remaining proofread problems
    Fix the various remaining proofread problems in the texts.

0.0.48 (2026-05-24)
-------------------

(skipped because of publish problem)

0.0.47 (2026-05-24)
-------------------

(skipped because of publish problem)

0.0.46 (2026-05-24)
-------------------

-   FEATURE: Config management via MCP
    Allow `ase config` to be managed via MCP, too.

-   IMPROVEMENT: Proofread skill rework
    Greatly improve the `ase-docs-proofread` skill (better interactive dialog, sub-agent for
    investigation, more precise output).

-   IMPROVEMENT: Java and Maven support
    Add Java/Kotlin/Maven package support to the `ase-arch-discover` skill.

-   BUGFIX: Glob pattern parsing
    Fix the argument parsing with glob patterns in the skill option parsing.

-   CLEANUP: Proofreading problems
    Fix many proofreading problems across the documents.

0.0.45 (2026-05-24)
-------------------

-   IMPROVEMENT: Proofreading skill
    Add the new `ase-docs-proofread` skill.

-   IMPROVEMENT: Terminology document
    Add `docs/agentic-software-engineering.md` for some definitions.

-   IMPROVEMENT: README rendering
    Improve the rendering of `README.md`.

-   CLEANUP: Proofreading problems
    Fix many proofreading problems.

0.0.44 (2026-05-23)
-------------------

-   IMPROVEMENT: Persona style refinement
    Further improve the persona style in `ase-persona.md`.

0.0.43 (2026-05-23)
-------------------

-   IMPROVEMENT: Persona style refinement
    Further improve the persona style in `ase-persona.md`.

-   BUGFIX: Typo
    Fix a typo in the `ase-meta-changes` skill.

-   UPDATE: Dependency upgrade
    Upgrade NPM dependencies.

-   UPDATE: Documentation sync
    Update the documentation (`AGENTS.md`, configuration, setup, usage-tool) to reflect reality.

-   UPDATE: README wording
    Refine the README wording for more precision.

-   CLEANUP: Trailing blank lines
    Add back the missing trailing blank lines in the meta and skill files.

-   CLEANUP: Node modules ignored
    Explicitly ignore `node_modules` also in the plugin subdirectory.

0.0.42 (2026-05-23)
-------------------

-   FEATURE: KV batch interface
    Add a KV batch interface MCP tool to speed up the `ase-code-analyze` skill.

-   IMPROVEMENT: Code skill tenets
    Improve the tenets in the craft/resolve/refactor skills.

-   IMPROVEMENT: Lighter output styling
    Improve and lighten the output styling across the skills.

-   BUGFIX: KV store fixes
    Various bugfixes to the KV store.

-   CLEANUP: Analyze skill reformatting
    Reformat the `ase-code-analyze` skill.

-   CLEANUP: KV store cleanups
    Various cleanups to the KV store and skills.

0.0.41 (2026-05-23)
-------------------

-   IMPROVEMENT: HTTP request rate limiting
    Rate-limit the HTTP requests in `ase-skills.ts` to 4 concurrent ones.

-   IMPROVEMENT: Decision matrix as MCP tool
    Migrate the weighted decision matrix calculation of the "evaluate" skill into an MCP tool.

-   IMPROVEMENT: Discovery fetching as MCP tool
    Migrate the parallel WebFetch and sorting functionality of the "discover" skill into an MCP
    tool.

-   IMPROVEMENT: Discovery overview table
    Add the USP/Crux/Gotcha overview table also to the "discover" skill.

-   REFACTOR: HTTP client migration
    Migrate from the Axios to the OFetch NPM package.

-   CLEANUP: Redundant persona inclusion
    Remove the inclusion of `ase-persona.md` from all skill files, as it is part of the
    constitution.

0.0.40 (2026-05-22)
-------------------

-   CLEANUP: Precise skill tool calls
    Be more precise in calling the `Skill` tool.

-   REFACTOR: Control constructs factored out
    Factor out the control constructs from `ase-skill.md` into `ase-control.md` to have them
    available for `ase-persona.md`.

0.0.39 (2026-05-22)
-------------------

-   IMPROVEMENT: Code skill refinement
    Refine the `ase-code-craft`, `ase-code-refactor`, and `ase-code-resolve` skills.

-   IMPROVEMENT: Direct edit transition
    Directly transition at the end of craft/refactor/resolve to the edit skill.

0.0.38 (2026-05-22)
-------------------

-   IMPROVEMENT: Less verbose evaluation
    Reduce the verbose LLM output in the `ase-meta-evaluate` skill.

-   IMPROVEMENT: Derived task id
    Derive a task id if the current one is still `default` in the craft/resolve/refactor skills.

-   BUGFIX: Automatic sudo selection
    Automatically choose `sudo` for `npm install -g` commands when necessary in `ase setup`.

-   BUGFIX: Missing task id set
    Also set `ase-task-id` in the `ase-code-resolve` skill.

0.0.37 (2026-05-21)
-------------------

-   IMPROVEMENT: Verbose task listing
    Add a `-v`/`--verbose` option to the `ase-task-list` skill for explicitly requesting a verbose
    output.

-   IMPROVEMENT: Agent status to tmux
    Add support (via hooks) for the agent ready/busy status which is sent to tmux.

-   IMPROVEMENT: Copilot under PowerShell
    Add GitHub Copilot support under PowerShell (including newer hooks).

-   BUGFIX: Obsolete hook matcher
    Remove the obsolete matcher in the plugin hooks.

-   CLEANUP: Consistent dialog naming
    Use a consistent naming of the dialog across the skills.

0.0.36 (2026-05-18)
-------------------

-   IMPROVEMENT: Missing skill tags
    Add the missing `<skill>` tags to multiple skills (arch-discover, code-*, meta-*).

-   IMPROVEMENT: Persona overrules skills
    Give the persona style more ability to overrule the skill rules in `ase-skill.md`.

-   IMPROVEMENT: README restructuring
    Restructure the README (move the setup section to the top).

-   BUGFIX: Wrong counting
    Fix the counting in the `ase-meta-quorum` and `ase-meta-evaluate` skills.

-   BUGFIX: Wrong block count
    Fix the block count in the `ase-arch-analyze` skill.

-   BUGFIX: Getopt syntax issues
    Fix the XML, regexp, JSON, and other syntax issues in `ase-getopt.md`.

-   BUGFIX: Dialog option minimum
    Fix multiple issues in `ase-dialog.md` (require a minimum of 2 options for the user dialog
    tools).

-   BUGFIX: Missing closing quote
    Add the missing closing quote in the `ase-code-*` and `ase-task-*` skills.

-   BUGFIX: Auto option logic
    Fix the logic of the `-a`/`--auto` option in the `ase-code-{craft,refactor,resolve}` skills.

-   UPDATE: Design decisions documented
    Document the design decisions and OS context in the README.

-   CLEANUP: Reduced ambiguity
    Reduce the ambiguity and clean up the semantics in `ase-skill.md`, `ase-plan.md`, and multiple
    skills.

-   CLEANUP: Small skill cleanups
    Small cleanups across the skills.

0.0.35 (2026-05-18)
-------------------

-   BUGFIX: Plugin manifest commit
    Commit also the `plugin/package.json` updates on "npm start publish".

0.0.34 (2026-05-18)
-------------------

-   IMPROVEMENT: Operation modes diagram
    Draw an operation modes matrix diagram.

-   BUGFIX: Plugin version replacement
    Replace the version on "npm start publish" also in `plugin/package.json`.

-   CLEANUP: Diagram cropping
    Crop the diagram SVGs.

0.0.33 (2026-05-18)
-------------------

-   IMPROVEMENT: Enable and disable commands
    Add `ase setup enable` and `ase setup disable` for enabling/disabling ASE in the agent tool.

-   IMPROVEMENT: Truncated draft section
    Truncate the IMPLEMENTATION DRAFT section in the `ase-task-edit` skill.

-   IMPROVEMENT: Option parsing infrastructure
    Add an `ase-getopt.md` (plugin) and `ase-getopt.ts` (tool) for the option parsing.

-   IMPROVEMENT: Auto and next options
    Support the options `-a`/`--auto` (prefer A1) and `-n`/`--next` (choose step) in the
    `ase-code-{craft,refactor,resolve}` skills.

-   IMPROVEMENT: Next option in task skills
    Support the option `-n`/`--next` (choose step) in the
    `ase-task-{edit,implement,preflight,reboot}` skills.

-   IMPROVEMENT: Plan handling option
    Support the option `-p`/`--plan` (choose previous-plan handling) in the `ase-task-edit` skill.

-   BUGFIX: Plugin bundling
    Fix the bundling of the plugin into the tool.

-   BUGFIX: Premature implementation
    Try to force the `ase-code-{craft,refactor,resolve}` skills even harder to not immediately
    implement.

0.0.32 (2026-05-18)
-------------------

-   IMPROVEMENT: Markdown linting infrastructure
    Add the markdown linting infrastructure to the plugin directory.

-   IMPROVEMENT: PDF diagram versions
    Provide PDF versions of the docs diagrams.

-   UPDATE: Copilot information
    Add GitHub Copilot CLI information to the README.

-   BUGFIX: Workflow diagram source
    Fix the `docs/workflow` diagram source and SVG.

-   CLEANUP: Markdown linting issues
    Fix the markdown linting issues in the plugin skills and meta files.

0.0.31 (2026-05-18)
-------------------

-   IMPROVEMENT: Bundled plugin installation
    As `claude plugin install` does not support pinned versions, install the plugin from the bundled
    version of the NPM package.

-   IMPROVEMENT: Agent tool identification
    Provide `<ase-agent-tool/>` in the context and `ASE_AGENT_TOOL` in the environment to identify
    the agent tool.

-   IMPROVEMENT: Portable dialog tools
    Make the skills more portable by using `AskUserQuestion` in Claude Code and `ask_user` in GitHub
    Copilot CLI.

-   IMPROVEMENT: Task skill objectives
    Add `<skill>` tags and objectives to all `ase-task-*` skills and use them in the skill-started
    status output.

-   IMPROVEMENT: Persisted analysis findings
    Add the kv-store persistence of findings to the `ase-arch-analyze` skill and unify the kv key
    naming.

-   IMPROVEMENT: Setup status output
    Improve the status output and display the ASE version during the setup operations.

-   BUGFIX: Wrong frontmatter description
    Fix a wrong description in the `ase-task-delete` skill frontmatter.

0.0.30 (2026-05-17)
-------------------

-   REVAMPING: Plan mode abandoned
    Reimplement the `ase-task-*` skills to no longer use the agent harness "plan mode", as the
    `ExitPlanMode` tool is Claude Code specific and cannot be customized in any reasonable way.

0.0.29 (2026-05-16)
-------------------

-   IMPROVEMENT: Interactive next step
    At the end of the craft/resolve/refactor skills, interactively ask for the next step.

-   IMPROVEMENT: Key/value storage tools
    Provide a key/value storage MCP tool set for temporary information sharing in skills.

-   IMPROVEMENT: Problem persistence
    Use the new key/value MCP for persisting problems between `ase-code-analyze` and
    `ase-code-resolve`.

-   IMPROVEMENT: Package cohesion aspects
    Add the package-cohesion audit aspects (SA19-SA21) to the `ase-arch-analyze` skill.

-   IMPROVEMENT: Atomic config management
    Use an atomic cross-process config file management to avoid conflicts.

-   IMPROVEMENT: Service shutdown handling
    Improve the port handling and timeout handling in the MCP service shutdown.

-   IMPROVEMENT: In-flight request tracking
    Improve the SIGKILL handling and track the in-flight requests in the MCP service.

-   BUGFIX: Hook argument quoting
    Correctly quote the arguments on the env variable exports in the session-start hook.

-   BUGFIX: Service reconnect logic
    Fix the MCP service reconnect logic.

-   BUGFIX: Root-level config validation
    Fix the root-level config validation.

-   BUGFIX: Config path up-walking
    Fix the config path up-walking.

-   BUGFIX: Task id in session start
    Always set the task id in the session-start hook.

-   BUGFIX: Scope information display
    Fix the scope information display in `ase config`.

-   REFACTOR: Timestamp module
    Move the "timestamp" MCP tool into its own `ase-timestamp.ts` module.

0.0.28 (2026-05-16)
-------------------

-   IMPROVEMENT: Session end hook
    Add a "session-end" hook for removing the session storage again.

-   IMPROVEMENT: Per-project task storage
    Store the tasks per project and not per user.

-   IMPROVEMENT: Elaborate age specification
    Support a more elaborate age specification in the `ase task purge` command.

-   REFACTOR: Bundled command registration
    Bundle the logic, CLI parsing, and MCP service registration together.

-   REFACTOR: Shared service probing
    Move the shared service probing into the service functionality.

0.0.27 (2026-05-16)
-------------------

-   IMPROVEMENT: Task list as table
    Render the `ase-task-list` output as a Markdown table with mtime information.

-   IMPROVEMENT: Break construct support
    Support the `<break/>` construct for an early stop of the `<for/>` repetition in skills.

-   IMPROVEMENT: XML syntax clarification
    Clarify the XML syntax usage in the meta skill for a more precise LLM behavior.

-   IMPROVEMENT: Aligned skill outputs
    Align the outputs across the skills (`ase-task-list`, craft/refactor/resolve family, etc.).

-   IMPROVEMENT: Disagreement fallback
    Provide a fallback definition for disagreement in the `ase-meta-quorum` skill.

-   IMPROVEMENT: Agentic levels diagram
    Add an agentic levels diagram with descriptions to the documentation.

-   IMPROVEMENT: Java and Kotlin support
    Provide a rough Java/Kotlin package support in the `ase-code-insight` skill.

-   IMPROVEMENT: Stronger error typing
    Improve the TypeScript typing (use `unknown` for caught errors) in the tool.

-   IMPROVEMENT: Session id verification
    Verify the given session id in `ase hook session-start`.

-   BUGFIX: Persona style application
    Ensure the skills apply the `agent.persona` style correctly.

-   BUGFIX: Language-aware prohibitions
    Make the constitution semicolon/brace prohibitions language-aware.

-   BUGFIX: Allowed-tools lists
    Fix the allowed-tools lists and add the missing tool entries in multiple skills.

-   BUGFIX: Typos and references
    Fix the typos, wrong references, and syntax issues across the skills.

-   BUGFIX: Control-flow logic
    Fix a logic bug in the skill control-flow handling.

-   BUGFIX: Newer timestamp tool
    Use the newer `timestamp` MCP tool (drop the positional parameter).

-   BUGFIX: Service probe leak
    Do not leak a resource in the MCP service probe.

-   BUGFIX: Plan mode clearing
    Omit clearing the plan mode outside the plan mode in `ase-task-edit`.

-   BUGFIX: Swapped startup output
    Fix the swapped tool and plugin in the startup output.

-   REFACTOR: Task list skill
    Split the `task list` functionality into an own `ase-task-list` skill.

-   REFACTOR: Shared probe module
    Factor out the identical probe code into an own module in the MCP service.

-   UPDATE: Dependency upgrade
    Upgrade NPM dependencies.

-   CLEANUP: Skill cleanups
    Multiple cleanups to various skills.

-   CLEANUP: Task list skill cleanup
    Clean up the `ase-task-list` skill.

-   CLEANUP: Debugging leftovers
    Remove the debugging leftovers.

0.0.26 (2026-05-13)
-------------------

-   IMPROVEMENT: Faster startup times
    Speed up the startup times by migrating from `npm view` to the cache-using `update-notifier`.

-   IMPROVEMENT: Version in statusline
    Provide the Claude Code and ASE version in the statusline under `%V`.

-   CLEANUP: Output style placeholder
    Rename the `ase statusline` placeholder `%o` to `%O` for the output style.

0.0.25 (2026-05-13)
-------------------

-   IMPROVEMENT: Skill renaming for grouping
    Rename the skills for a clearer grouping: `ase-meta-task` to `ase-task-id`, `ase-spec-*` to
    `ase-task-*`, and `ase-code-{changes,commit}` to `ase-meta-{changes,commit}`.

0.0.24 (2026-05-11)
-------------------

-   IMPROVEMENT: Task id honored
    Improve the edit skill to honor a task-id.

-   CLEANUP: Code cleanups
    Various code cleanups.

0.0.23 (2026-05-11)
-------------------

-   IMPROVEMENT: Timestamp MCP tool
    Add a "timestamp" MCP tool to the service for use by the skills.

-   IMPROVEMENT: Task id as prefix
    Support a task id as prefix for the craft/refactor/resolve skills.

-   IMPROVEMENT: Timestamp tool adoption
    Use the new "timestamp" MCP tool instead of `Bash(date)` to figure out the time.

-   CLEANUP: Code skill alignment
    Align the craft/refactor/resolve skills.

0.0.22 (2026-05-10)
-------------------

-   IMPROVEMENT: Task deletion after implement
    At the end of the `ase-spec-implement` skill, delete the task.

-   IMPROVEMENT: Headless mode support
    Support the `ASE_HEADLESS` mode for skipping the constitution banner under `claude -p` use by
    claudeX.

-   IMPROVEMENT: Initial Copilot support
    Add the initial GitHub Copilot CLI support to the `ase setup` commands and provide the
    marketplace/plugin JSON config files.

-   IMPROVEMENT: Extended changes context
    Improve the `ase-code-changes` skill by extending its context when necessary.

-   IMPROVEMENT: Copilot pre-tool-use hook
    Add support for the Copilot preToolUse hook.

-   IMPROVEMENT: Copilot status line
    Add a `-t`/`--tool` option to `ase statusline` and support the GitHub Copilot CLI status line.

-   BUGFIX: Allowed-tools Bash pattern
    Fix the allowed-tools Bash pattern syntax in the `ase-meta-chat` skill.

-   BUGFIX: Session name in statusline
    Omit the session name in the `ase statusline` output for now.

-   BUGFIX: Development mode base directory
    `ase setup install` in development mode has to use the ASE base directory, not the cwd.

-   BUGFIX: Log output stream
    Send the logs to stderr instead of stdout to not interfere with e.g. MCP on stdin/stdout.

-   UPDATE: Copilot support mentioned
    Mention the rudimentary GitHub Copilot CLI support in the README.

-   CLEANUP: Debugging leftovers
    Remove the debugging leftovers in `plugin/hooks/hooks.json` and `ase-hook.ts`.

-   CLEANUP: Indentation
    Fix the indentation in the `ase-spec-implement` skill.

0.0.21 (2026-05-07)
-------------------

-   IMPROVEMENT: Lint aspect refinement
    Expand and refine the `ase-code-lint` aspects A06/A20 with sub-aspects, severity guidance, and
    technology-neutral rules.

-   IMPROVEMENT: Diagram clip warning
    Emit a clip warning in the rendered diagram and honor the env-driven terminal size defaults in
    the MCP service.

-   IMPROVEMENT: Finding report filters
    Add evidence-grounded and contract-aware finding-report filters to the skill meta rules.

-   BUGFIX: Service health check
    Add a health check and auto-reconnect/restart when the MCP service is unavailable.

-   UPDATE: Dependency upgrade
    Upgrade dependencies.

0.0.20 (2026-05-04)
-------------------

-   CLEANUP: Chalk-based coloring
    Switch `ase statusline` from hard-coded ANSI sequences to the use of the NPM package `chalk`.

-   IMPROVEMENT: Additional placeholders
    Provide a bunch of additional `%x` placeholders for various token, cost, and Git information in
    `ase statusline`.

-   IMPROVEMENT: Icon and label options
    Provide `--no-icons` and `--no-labels` options to `ase statusline`.

-   IMPROVEMENT: Statusline refactoring
    Refactor the `ase statusline` CLI command to support a flexible expansion of information and
    coloring.

-   IMPROVEMENT: Plugin install retries
    Retry `claude plugin install` up to 3 times in `ase setup`.

-   BUGFIX: Missing plugin tolerated
    Tolerate a missing plugin on `ase setup uninstall` and `ase setup update`.

-   BUGFIX: Unsupported dialog markup
    Remove the unsupported Markdown formatting from the `ase-spec-edit` user dialog.

0.0.19 (2026-05-03)
-------------------

-   IMPROVEMENT: Statusline command
    Provide an `ase statusline` CLI command (factored out of the claudeX sister project).

0.0.18 (2026-05-03)
-------------------

-   FEATURE: Architecture analysis skill
    Add the `ase-arch-analyze` skill (formerly `ase-code-audit`/`ase-code-architect`) for a software
    architecture review.

-   FEATURE: Two-phase task workflow
    Switch to a new task-based (plan-mode supported) two-phase workflow.

-   FEATURE: Task edit command
    Add an `ase task edit <id>` CLI command for task plan editing.

-   FEATURE: Accepted severity reporting
    Support the ACCEPTED severity and clustered tradeoff reporting in the arch-analyze skill.

-   IMPROVEMENT: Extended Bash allow-list
    Extend the plugin Bash allow-list (git read-only commands, analysis pipes, audit metrics).

-   IMPROVEMENT: Service stop on update
    Always stop the service on update and uninstall.

-   IMPROVEMENT: Routed overview diagram
    Route the architecture overview diagram through the `ase-meta-diagram` skill.

-   IMPROVEMENT: Arch-analyze polish
    Polish the arch-analyze skill (compactness, control-flow hint, unicode diagrams, code-based
    architecture detection).

-   IMPROVEMENT: Status messages
    Provide a status message during the operations.

-   IMPROVEMENT: Standalone skill hint
    Add a standalone skill hint.

-   REFACTOR: Settings file dropped
    Drop `plugin/settings.json` and move the Bash allow-list into the skill `allowed-tools`.

-   REFACTOR: Arch-analyze aspect restructuring
    Restructure the arch-analyze aspects (merge redundancies, split governance, render via `ase
    diagram`).

-   BUGFIX: Wrong block count
    Fix the block count in the arch-analyze skill (5 to 6).

-   BUGFIX: Skill name typo
    Fix a typo in the skill name (`ase-arch-analyse` to `ase-arch-analyze`).

-   UPDATE: Version bump
    Bump the version to 0.0.18.

-   UPDATE: Documentation sync
    Update the documentation for the latest changes.

-   CLEANUP: Trailing whitespaces
    Remove all trailing whitespaces from the source files.

-   CLEANUP: Frontmatter and setup cleanup
    Cleanup the frontmatters, setup code, and reduce the text.

-   CLEANUP: Neutralized examples
    Neutralize the project-specific examples in the anomaly annotation rules.

-   CLEANUP: Diagram skill reference
    Rename the `ase-diagram` skill reference to `ase-meta-diagram`.

0.0.17 (2026-05-03)
-------------------

-   CLEANUP: Unused variables
    Remove the unused variables except for the "boxing" (coming soon).

-   CLEANUP: Chat skill renamed
    Rename `ase-meta-llm` to `ase-meta-chat` to better fit to `ase-meta-search`.

-   IMPROVEMENT: Task editing commands
    Support `ase task list|load|save|delete|purge` for task editing.

-   IMPROVEMENT: Persona and task configuration
    Let the persona and task be configured with `ase-meta-{persona,task}` and the corresponding MCP
    tool.

-   IMPROVEMENT: Persona activation on startup
    Activate the persona on startup and provide the user and project information initially, too.

-   IMPROVEMENT: Tool lookup in PATH
    Ensure tools like `npm` and `claude` are found in `$PATH`.

-   IMPROVEMENT: Version hint on startup
    Show the current and latest version on startup, with a hint on available updates.

-   IMPROVEMENT: External command running
    Improve the running of external commands (suppress the output on success, emit it on failure).

-   UPDATE: Prerequisites documented
    Document the prerequisites.

-   CLEANUP: Usage documentation
    Update the documentation and improve the wording for the usage of the plugin and tool.

0.0.16 (2026-05-02)
-------------------

-   IMPROVEMENT: Developer bootstrapping files
    Add the `bin/ase{,.sh,js}` bootstrapping files for developers.

-   IMPROVEMENT: Setup convenience commands
    Add the `ase setup install|update|uninstall` commands for convenience.

-   IMPROVEMENT: Tightened diagram output
    Tighten the `ase-meta-diagram` skill output to suppress extraneous text.

-   BUGFIX: Pre-tool-use hook
    Fix the pre-tool-use hook in `plugin/hooks/hooks.json`.

-   UPDATE: Dependency upgrade
    Upgrade dependencies.

-   CLEANUP: Documentation cleanup
    Cleanup the docs.

0.0.15 (2026-05-02)
-------------------

-   FEATURE: Diagram MCP tool
    Add a `diagram` tool to the `ase` MCP service and use it in the `ase-meta-diagram` skill.

-   FEATURE: MCP bridge command
    Add an `ase mcp` command which uses the `ase service` under the hood.

-   FEATURE: Automatic service installation
    Auto-install the MCP service.

-   IMPROVEMENT: Diagram command improvement
    Improve the `ase diagram` command (TTY querying, output truncation, color mode detection).

-   IMPROVEMENT: Diagram skill simplification
    Improve the `ase-meta-diagram` skill (drop the diagram-width option since the LLM no longer
    renders).

-   IMPROVEMENT: MCP service always allowed
    Always allow the MCP service.

-   BUGFIX: Service start and stop warnings
    Fix the warnings on `ase service start/stop`.

-   UPDATE: Service availability documented
    Document the MCP service availability.

-   CLEANUP: Diagram skill cleanup
    Final cleanup to the diagram skill.

0.0.14 (2026-05-01)
-------------------

-   FEATURE: Diagram CLI subcommand
    Add an `ase diagram` CLI subcommand that renders Mermaid source to ASCII/Unicode.

-   FEATURE: Diagram skill
    Add an `ase-meta-diagram` skill with diagram rendering rules.

-   BUGFIX: Hook-based settings
    Convert the not allowed `plugin/settings.json` into a hook-based approach.

-   IMPROVEMENT: Routed diagram rendering
    Route all meta and consumer skills through the `ase-diagram` skill.

-   UPDATE: Dependency upgrade
    Upgrade dependencies.

0.0.13 (2026-04-30)
-------------------

-   FEATURE: Component discovery skill
    Add the comprehensive `ase-arch-discover` skill.

0.0.12 (2026-04-30)
-------------------

-   FEATURE: Alternative evaluation skill
    Add the comprehensive `ase-meta-evaluate` skill.

-   IMPROVEMENT: Persona skill improvement
    Improve the persona skill.

-   IMPROVEMENT: Explain skill improvement
    Improve the explain skill.

-   IMPROVEMENT: Colored bullets
    Use colored bullets.

-   BUGFIX: Markdown fixes
    Fix the markdown.

-   UPDATE: More project information
    Provide more information about ASE.

-   CLEANUP: Documentation consolidation
    Consolidate the documentation in the `docs/` folder.

-   CLEANUP: Skill and icon cleanups
    Minor skill and icon cleanups.

0.0.11 (2026-04-27)
-------------------

-   BUGFIX: Markdown in persona skill
    Fix the markdown in the `/ase-meta-persona` skill.

-   UPDATE: Task skill documented
    Document the `/ase-meta-task` skill and the `ase hook session-start` command.

0.0.10 (2026-04-27)
-------------------

-   FEATURE: Task id skill
    Add a task skill (`ase-meta-task`) for get/set of a unique task id.

-   FEATURE: Skill context variables
    Add variables for locating files in the skill context.

-   IMPROVEMENT: Git commands allowed
    Allow git commands in the code-changes and code-commit skills.

-   IMPROVEMENT: Session start hook in CLI
    Move the session-start hook code into the CLI as `ase hook session-start`.

-   IMPROVEMENT: Hook on compaction
    Also run the session-start hook on compaction.

-   IMPROVEMENT: Task id environment variable
    Honor the `ASE_TASK_ID` environment variable for the task id.

-   IMPROVEMENT: More startup context
    Provide more startup context information.

-   IMPROVEMENT: Optional objective output
    Skip the objective output if not given in the skill.

-   BUGFIX: Allowed-tools Bash pattern
    Fix the allowed-tools Bash pattern for the ase commands in the skills.

-   CLEANUP: Descriptor fields
    Add more fields to the plugin and marketplace descriptors.

-   CLEANUP: Session start hook script
    Cleanup the session-start hook script.

-   CLEANUP: Config scope description
    Improve the description of the config scopes.

-   CLEANUP: Task config placement
    Place the task config under the project for now.

-   CLEANUP: Overlapping config variable
    Remove the `project.process.control` variable (it overlaps with `agent.process.autonomy`).

-   CLEANUP: Persona skill renamed
    Rename and clean up the persona skill.

0.0.9 (2026-04-22)
------------------

-   FEATURE: Persona skill
    Add a persona skill (`ase-meta-persona`).

-   FEATURE: Scoped configuration
    Provide a scoped configuration with a `--scope` option.

-   FEATURE: Configuration defaults
    Support default values in the configuration.

-   FEATURE: Agent configuration variables
    Add the agent configuration variables.

-   FEATURE: Unique session id
    Provide a unique session id in the session-start hook context.

-   IMPROVEMENT: Multi-line skill descriptions
    Use multi-line descriptions in the skill metadata.

-   BUGFIX: Makefile path and markup
    Fix the Makefile path and README markup.

-   UPDATE: README documentation
    Update the README documentation.

0.0.8 (2026-04-20)
------------------

-   FEATURE: Config init command
    Add an `ase config init <type>` command.

-   FEATURE: Service status subcommands
    Add the `status` and `ping` subcommands to the service.

-   FEATURE: Logging infrastructure
    Provide a logging infrastructure with string-based log levels.

-   FEATURE: Config edit loop
    Support an edit loop in `ase config edit`.

-   FEATURE: Partial key paths
    Support partial key paths in the configuration access.

-   IMPROVEMENT: Robust daemon handling
    Make the daemon timer, shutdown, port handling, and service probing more robust.

-   IMPROVEMENT: Service uptime reporting
    Report the service uptime on `ase service status`.

-   IMPROVEMENT: Atomic configuration set
    Make the configuration set operation atomic.

-   IMPROVEMENT: Send command and portability
    Improve the send command, output style, and spawning portability.

-   IMPROVEMENT: Commander-native style
    Adopt a more Commander-native style and restore the global `-V`/`--version` option.

-   IMPROVEMENT: Boxing renaming
    Improve the table output header and rename `box` to `boxing` with the classification factored
    out.

-   IMPROVEMENT: Command reordering
    Reorder the commands and code blocks for a better intuitiveness.

-   BUGFIX: Full logfile reading
    Avoid reading the entire logfile and fix the logging format.

-   BUGFIX: Incorrect log levels
    Handle incorrect log levels gracefully.

-   BUGFIX: Path comparison
    Resolve the real paths before comparison and stop at the git repository boundary.

-   BUGFIX: Delete operation pattern
    Mirror the `set` pattern in the `delete` operation.

-   BUGFIX: File descriptor leak
    Close a file descriptor leak.

-   BUGFIX: Non-scalar value validation
    Validate the non-scalar values and intermediate node types.

-   BUGFIX: Consistent exit codes
    Make the exit codes consistent across the commands.

-   BUGFIX: Undefined value handling
    Explicitly handle undefined values.

-   BUGFIX: Unnecessary confirmations
    Avoid unnecessary confirmation prompts.

-   UPDATE: Documentation and manpages
    Update the documentation and manual pages.

-   CLEANUP: Code and config cleanup
    Cleanup the code, eslint config, port handling, and terminal responses.

-   CLEANUP: Obsolete README and options
    Remove the obsolete README and unused options.

-   CLEANUP: Settings and project name
    Define the settings and add the project name.

0.0.7 (2026-04-19)
------------------

-   FEATURE: Config edit command
    Provide an `ase config edit` command and update the manual page.

-   FEATURE: Configuration schema validation
    Add schema validation for the configuration.

-   IMPROVEMENT: Config list as table
    Render `ase config list` as a nice table.

-   IMPROVEMENT: Non-leaf key complaint
    Complain on non-leaf keys in the configuration.

-   IMPROVEMENT: Type safety
    Improve the type safety and strictness.

-   REFACTOR: Commander migration
    Upgrade to Commander from Yargs and remove the agent stuff for now.

-   REFACTOR: Separate arguments
    Switch to separate arguments.

-   CLEANUP: Config command cleanup
    Cleanup the `ase config` command and config handling.

0.0.6 (2026-04-18)
------------------

-   FEATURE: Service command
    Add a `service` command to the CLI tool.

-   FEATURE: Top-level configuration
    Add a top-level configuration.

-   FEATURE: Spec skills
    Add the new spec skills (preflight, edit, implement).

-   IMPROVEMENT: Diagramming skill improvement
    Improve the diagramming skill with unicode character hints and if-construct support.

-   IMPROVEMENT: Diagram rendering rules
    Add diagram rendering rules and optional diagrams in the elaborate skill.

-   IMPROVEMENT: Diagram versus table
    Clarify the diagram vs. table distinction in the skill output.

-   IMPROVEMENT: Analyze skill improvement
    Improve the analyze/elaborate skills.

-   IMPROVEMENT: Spec skill improvement
    Improve the spec skills.

-   IMPROVEMENT: Language-agnostic linting
    Make the code-lint skill language-agnostic.

-   IMPROVEMENT: Model enforcement dropped
    Do not enforce the Opus model for now.

-   UPDATE: Dependency upgrade
    Update the dependencies.

-   CLEANUP: ASE directory ignored
    Ignore the `.ase` directory.

-   CLEANUP: Tool code cleanup
    Various tool and main code cleanups.

-   CLEANUP: Skill information reformatting
    Simplify and reformat the skill information.

0.0.5 (2026-04-13)
------------------

-   IMPROVEMENT: Full license text
    Add the license in full text.

-   IMPROVEMENT: README improvement
    Improve the README with a support hint and a "see also" section.

-   IMPROVEMENT: Quorum skill improvement
    Improve the quorum skill.

-   IMPROVEMENT: Collapsed skill items
    Experiment with collapsed items in the skills.

-   IMPROVEMENT: Commit skill finalized
    Finalize the commit skill.

-   BUGFIX: Plugin file references
    Fix the references in the plugin skill and agent files.

-   BUGFIX: Missing plugin entries
    Add the missing entries to the plugin configuration.

-   CLEANUP: Publish step fixes
    Cleanup and fix the "npm start publish" step.

-   CLEANUP: Argument syntax alignment
    Align the README and the syntax of the arguments in the skill files.

-   CLEANUP: Search skill renamed
    Rename the skill and agent from `ase-meta-websearch` to `ase-meta-search`.

0.0.4 (2026-04-13)
------------------

-   IMPROVEMENT: README improvement
    Improved the README with a diagram, caution hint, and homepage URL.

-   IMPROVEMENT: Commit skill
    Added the `ase-code-commit` skill.

-   IMPROVEMENT: ASE logo
    Added the ASE logo.

-   IMPROVEMENT: GitHub release information
    Provide the GitHub release information on "npm start publish".

-   BUGFIX: Missing SVG file
    Added the missing building-blocks SVG file.

-   UPDATE: Diagram update
    Updated the building-blocks and coding-assistance diagrams.

-   CLEANUP: README and skill cleanups
    Various README and plugin skill cleanups.

0.0.3 (2026-04-12)
------------------

-   IMPROVEMENT: Refactoring skill
    Add the `ase-code-refactor` skill.

0.0.2 (2026-04-12)
------------------

-   IMPROVEMENT: Version printing
    Print the version on loading.

0.0.1 (2026-04-12)
------------------

-   IMPROVEMENT: Plugin infrastructure
    Added the Claude Code plugin infrastructure with marketplace support.

-   IMPROVEMENT: CLI tool skeleton
    Added the CLI tool skeleton with a yargs-based command structure.

-   IMPROVEMENT: Imported skills
    Imported the lint, craft, insight, and other Claude Code skills.

-   IMPROVEMENT: GitHub Pages site
    Added the GitHub Pages site and the static deployment workflow.

-   IMPROVEMENT: Build infrastructure
    Added the top-level build infrastructure with stx integration.

-   IMPROVEMENT: Agent constitution
    Added the constitution (`AGENTS.md`) for the agent instructions.

-   IMPROVEMENT: Analysis skill improvement
    Improved the analysis and insight skills.

-   IMPROVEMENT: Error handling
    Improved the error handling and duplicate hook avoidance.

-   BUGFIX: Descriptions and typos
    Fixed the descriptions, references, typos, and comments.

-   UPDATE: Karpathy guidelines inlined
    Inlined the Andrej Karpathy coding guidelines.

-   UPDATE: AGENTS.md switch
    Switched from `CLAUDE.md` to `AGENTS.md` with a hook-based delivery.

-   UPDATE: Consistent plugin prefix
    Used the `ase-` prefix for the plugin parts consistently.

-   CLEANUP: Code and config cleanups
    Various code and configuration cleanups.

0.0.0 (2026-04-01)
------------------

(first rough cut of library)

