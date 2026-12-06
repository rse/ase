# ase-task-board(1) -- Show the interactive task board of the project

## SYNOPSIS

`ase task board`
\[`-h`|`--help`\]
\[`-w`|`--web`\]
\[`--no-open`\]
\[`-T`|`--task` *id*\]

## DESCRIPTION

**ase task board** shows the *task board* of the current project: all
persisted task plans of the task store of the project (see
`ase-task`(1)) as *cards* in the *lanes* of the effective task
lifecycle model (see `ase task lifecycle`), following all changes of
the task plans live. It comes in two variants:

- the interactive *terminal board* (the default, requiring an
  interactive terminal on standard input and output), and
- the *web board* in the browser (with `--web`).

Both are clients of the *ASE* service of the project (see
`ase-service`(1), started if not yet running), which alone accesses the
task store (see `project.task.store.url`) and the agent relay (see
`project.relay.url`) for them, so both boards always show the same.

The lanes are grouped by the phases of the lifecycle model plus a
final `Done` phase of the finished states, where within a phase the
entry state comes first, the active state second, and the parking
state last. The cards of the *active* lanes (the states a task is
actively worked on) are shown in the accent color (default: blue), the
cards of the *parking* lanes in the normal color, and the cards of the
finished lanes in the dim color (default: grey), while the selected
card is shown in the signal color (default: red).

A card shows the task id (inverse, behind a `≡`, and of an epic, i.e.,
a task being its own group, additionally behind a `♛`), its group (if
any, between `♛` and `▶`), its markers, and its title, the latter cut
onto a single line or, toggled with `t`, wrapped onto at most three
lines. The markers are:

- `[✎]`: an edit request of the task is pending (see `ase-agent-editor`(1)).
- `[✎…]`: an edit request of the task is being processed.
- `[✎✗]`: an edit request of the task failed.
- `[⚖`*size*`]`: the effort of the task, i.e., the T-shirt size
  (`XS`, `S`, `M`, `L`, or `XL`) of its valid `Effort:` key (see
  `ase-agent-estimator`(1)), absent for an unestimated task.
- `⚉` *name*: a badge on the top border of the card, naming an
  agent busy with the task (inverse), resp. the agent the task is
  assigned to.
- `☺` *name*: a badge on the top border of the card, naming the
  person the task is assigned to.

Besides the *task lanes* view, the boards show the *task graph* view,
the dependency graph of the tasks derived from their `After:` keys
(where an epic implicitly comes after all other tasks of its group),
the *task stats* view with the statistics of the tasks, and with an
agent relay the *agent logs* view and the *agent graph* view (the web
board shows the agent logs view with a fleet configuration, too), and
with pseudo-terminal sessions the *board chats* view. All views are
cycled via `v`, while hovering over the `view:` value of the header
opens a pulldown menu of all views, where a click onto a view selects it
directly (a click onto the `view:` value itself does nothing).

The last shown view, the minimized lanes, the collapsed phases, the lane
heights, and the shown flags are persisted per project: for the terminal
board per user (see **FILES**), and for the web board in the local storage
of each browser. Each change of them is immediately applied to all other
open terminal boards of the user, resp. to all other open web boards in the
same browser, except the shown view, which each terminal board and
browser tab keeps on its own (a newly opened one starts in the last shown
view of any of them).

### Terminal Board

The terminal board runs in the alternate screen of the terminal and
requires a window of at least 40 columns and 18 rows.

Its header shows the project, the task lifecycle model, the number of
unfinished and of all tasks, the current view, and the `filter:` field
(with its `✕` clear button), below it the warnings of the board (e.g. on
dependency cycles), and its footer shows the information line, up to
four key hint lines (hidden and shown via `?`, where the information
line reminds of `?` while they are hidden), and the status line
with the connection state of the *ASE* service (`●` connected, `○`
disconnected, reconnected automatically), the kind and connection
state of the task store, the number of agents and the connection state
of the agent relay (if any), and the *ASE* version, or a notice instead.

In the task lanes view, lanes can be minimized (`m`), lane rows collapsed
(`C`), and phases collapsed (`c`), and the selected lane can be
*grown* via `g` to the full board, showing all its cards in a grid of
at least four columns. The selected lane can also be resized in height
against its neighbor lane (`+` and `-`), resp. the lane heights of its
phase reset (`0`).

A card opens its plan in a full-height *task dialog* (`⏎` or a mouse
double click), which shows the frontmatter keys, the predecessors and successors
of the task (a click onto one opens its task dialog), and the plan body,
followed by the attachments of the plan as further tabs, where a diff
attachment (type `text/x-diff`, like the implementation draft or the change
set snapshot `kind="changeset"` of the `implementer` and `integrator`
agents) is colored per line, YAML and JSON data are syntax-highlighted,
and a change set snapshot older than the plan is marked `(stale)`.

While the task dialog is open, the last change of the shown plan is displayed
as a diff in the plan tab, with the removed and added lines colored (in the
terminal board also signed) and their changed words shown inverse, until `#` clears it or a next change
replaces it. Closing the task dialog or switching to another task drops it.

A task is moved into another state (changing its `Status:`) either by
picking it up with `SPACE` and dropping it with a second `SPACE` onto
the selected lane (only lanes whose state is reachable from the current
state in the lifecycle model accept the task, and are shown in bold),
or via the *transfer popup* of `T`, which lists all lane states (as
*phase* `▷` *state*, starting at the current state), where the states
not reachable from the current state are dimmed. While a task is picked
up, all actions on tasks (`⏎`, `e`, `N`, `x`, `D`, `T`, `A`, `E`, `R`,
and the double click onto a task) and the `filter:` field (with its
`✕` clear button) are disabled in both boards, whose key hints then
show only the keys working, while switching the view cancels the move.

A task is assigned (changing its `Assignee:`) via the *assign popup* of
`A`: its assignee field, prefilled with the current assignee, accepts
any name, while its drop-down suggests the names containing the typed
one: `none` (unassigning the task, like an empty field), then the
users of `project.users` (else the current user) with `☺`, then the
agents present at the agent relay with `⚉`, each sorted, except the
agents which never take a task by its assignee (the request agents,
like `ase-agent-editor`(1), and the phase agents of an `unclaimed`
definition). With a
non-empty `project.users`, a name neither suggested nor the current
user is marked `unknown`, and its assignment is warned about (see
`ase-task-assign`(1)).

`e` edits the selected task plan with the plan editor of the terminal
board (with the key bindings of `board.tui.editor.keymap`, and with
Markdown syntax highlighting) in the *editor pane* (see **Task
Chat**), which replaces the plan in the task dialog of the task (opened
on its plan tab) until the editor is quit, where the last written text
is saved (only if the plan was not changed meanwhile, like in the web
board). A task dialog opened just for editing is closed again
afterwards, and a draft which failed to save is offered for restoring
on the next `e`
(also after a restart, as it is kept in the board state of the user),
by a confirmation popup (see **Draft Confirmation**). `N`
creates a new task by editing a pre-filled task plan (all frontmatter
keys, a free placeholder id, the initial state, and the section
template of the task format) in an editor pane in a window of its own,
which is stored under the id of its `Id:`
line (refused for an existing id, while an unchanged text creates no
task at all), where a text which failed to save is offered for
restoring on the next `N` (created again even if unchanged) until it is
emptied resp. discarded. `D` deletes the selected task after a confirmation.

`E` requests the edit of the selected task by a prompt (refused for a
finished task and while an edit of it is in progress), which
`ase-agent-editor`(1) then processes via the `ase-task-edit` skill. The
prompt popup is prefilled with the prompt of a cancelled request resp.
of the most recent failed request (for a retry), and an empty prompt
is refused.

`R` requests the selected task by a prompt under a *request name*
(see `ase task request`), suggested from the request agents announced
to the agent relay (`edit` for `ase agent editor`, else the request
name of any other request agent), which the request agent of the name
then processes. An empty prompt is refused, unless all request agents
of the name announced to the agent relay accept the prompts of their
requests as optional (e.g., the `research` requests of `ase agent
researcher`, see `ase-agent-researcher`(1)) or ignore them. If all of
them ignore the prompts (e.g., the `estimate` requests of `ase agent
estimator --mode request`, see `ase-agent-estimator`(1)), the prompt
field is disabled, skipped by `TAB`, and no prompt is sent.

`x` chats about the selected task with the agent tool in the *chat
pane* of its task dialog (see **Task Chat**), continuing the earlier
chat about the task.

`/` focuses the `filter:` field of the header: its keywords are
matched case-insensitively against the task id and title, AND-combined
when separated by spaces and OR-combined when separated by commas. Each
OR-part first matches its keywords as literal substrings, and only if
this matches no task at all, it matches them *fuzzily* (keywords of at
least four characters also match words of a similar spelling). A
keyword `effort:`*size* (with *size* one of `XS`, `S`, `M`, `L`, or
`XL`, case-insensitively) instead exactly matches the tasks of this
effort size (its `Effort:` key), while a keyword of any other size is
an ordinary one. The lanes show only the matching tasks, the graph
additionally their direct predecessors and successors (dimmed and
dashed).

The terminal board supports the mouse (via SGR mouse reporting): a
click onto a card or a lane selects it, a double click onto a card
opens it, a double click onto a lane minimizes or maximizes it (resp.
shrinks a grown lane, resp. expands its collapsed phase), a click
onto the title of a phase selects it like `←`/`→` (its lane in the row
of the selected lane), a double click onto it collapses or expands it,
hovering over
the `view:` value of the header opens the pulldown menu of the views
(where a click onto a view selects it), a click onto the
`filter:` field focuses it, a click onto its `✕` clears it, and the
mouse wheel over a lane scrolls it. In the task graph view, a click onto a
task selects it and a double click opens it.

`M` disables the mouse support to regain the regular text selection of
the terminal (and enables it again). The terminal board enables the
*kitty keyboard protocol* if the terminal supports it, as only then
`Shift`+`⏎` is distinguishable from `⏎`.

### Web Board

With `--web`, the web board is served through the *ASE* service of the
project (see `ase-service`(1), started if not yet running) under
`http://127.0.0.1:`*port*`/task-board`, which is printed on standard
output (for another browser) and opened in the default browser (via
the opener of the platform, also under WSL, unless `--no-open` is given).

Each URL carries its own one-time login nonce (valid for 10 minutes,
resp. for 1 minute in the opened URL, as the browser opener exposes it
to all local users through the process list), which the page exchanges for the bearer token of the service and keeps
in its browser tab, so a reload keeps the login. Hence, the printed and
the opened URL differ, and each logs in one browser only. For further
browsers, `U` in a logged in web board copies a login URL with a fresh
nonce into the clipboard.

After a restart of the service with a new token, open the web board
again with `--web` (unnecessary with a `persisted` resp. `none`
`project.service.auth`). With a `persisted` token on a fixed `project.service.port`, the browser
keeps the token permanently, so also new tabs and browser restarts keep
the login. Before using a kept token, the page lets the service prove
its knowledge of the token, and drops the token on a refuted proof.

It offers the same views and keys as the terminal board, where a task
is additionally moved by dragging its card onto a reachable lane, a lane
is resized against its lower neighbor lane by dragging the grip bar
between both lanes, the graph is zoomed by the mouse wheel (and
`+`, `-`, and `0`) and panned by dragging it, and an image attachment
is zoomed by the mouse wheel. On a touch screen, a finger held still on
a card drags it, a moving finger scrolls the lane and the board, and a
double tap opens the task. Its minimized lanes, collapsed phases,
and lane heights are stored once per project in the local storage of
the browser, so all open web boards of the same browser share them and
pick up a change immediately.

On touch devices (without a mouse to point, as detected by the
browser), the color theme and the login URL are buttons at the end of
the header, and the key hints of the footer and of the task dialog are
buttons labeled by their action, which act like their key and are
always shown (also while the key hints are hidden), except for the
actions done by a finger: selecting and navigating by tapping, viewing
a task and collapsing a lane or phase by double tapping, transitioning
a held task and resizing a lane by dragging, and choosing a view by the
pulldown menu of the header. There, `⏎` inserts a line break into the
prompt of a request, which is sent by the button, and the task dialog
fits into the part of the page left by the on-screen keyboard while
a text field (like the task plan editor) has the focus. The task graph
and the agent graph are panned by one finger and zoomed by two fingers.

In the task dialog of the web board, `e` (or `✎` right of the tabs,
on the task plan tab, then `✕` for leaving the editor) edits the task plan
in a Markdown editor (in the task lanes and task graph views, `e` opens the
selected task directly for editing): `Ctrl`/`⌘`+`S` saves it, but only
if the plan was not changed meanwhile (else it offers to overwrite or
discard), and `ESC` cancels (after a confirmation if changed). With the
Vim or Emacs key bindings of `board.web.editor.keymap`, `:w`/`:q` resp.
`C-x C-s`/`C-x C-c` save resp. cancel instead. A text which failed to
save is kept as a draft in the browser and offered on the next edit.

A running service with other *ASE* code is never restarted, as this
would break the MCP connections of the agent sessions using it: an
older service without the needed board functionality fails the board
(restart it with `ase service stop` once no agent session uses it),
while a differing build is only warned about.

### Task Viewer

With `--task`, the terminal and the web board act as a *task viewer*:
instead of the board, they show only the task dialog of the given task,
spanning the entire window and following all changes of the task live.
All actions of the task dialog stay available, and a click onto a
predecessor or successor shows that task instead. The shown view of the
board stays untouched. An unknown task is refused with an error.

The terminal board quits on `q` or `Ctrl`+`C` only, and with a warning
once the shown task no longer exists (e.g. as it was deleted or renamed
elsewhere).

The web board has no closing keys, as a page cannot close its browser
tab. Once the shown task no longer exists, it shows only a notice, and
shows the task again as soon as it exists again.

### Task Chat

`x` (or, in the web board, the button `❯` in the header of the task
dialog) shows the *task chat* of a task below (resp. beside, see `X`)
its plan in its task dialog (opening the task dialog first), resp.
hides it again (as does
the button `✕` in the button bar of the chat): the chat with the agent
tool (of `$ASE_TOOL` of the *ASE* service, resp. of the terminal board,
else `claude`) about the task,
shared with `ase task chat --detachable` and with every other browser
showing it (see `ase-task-chat`(1)), and hence available under the same
conditions as a detachable chat (see `ase-chat`(1)). Showing the chat
starts the agent tool, unless it runs already, and a chat whose agent
tool ended starts again when shown again. A regular end of the agent
tool (like `/exit`) hides the chat, while a failed one keeps it shown
with a note, until it is closed (and then shown again to restart it).

A shown chat has the focus, framed in the signal color, and then takes
all keys: a click onto the task plan (or `Alt`+`Y`, resp. `Option`+`Y`)
gives them back to the task dialog (resp. its editor), a click into
the chat (or `Alt`+`Y` again) to the chat again, and `Alt`+`X` (resp.
`Option`+`X`) suspends the chat while it has the keys (and only then,
as `x` does it otherwise): it is hidden, while the agent tool keeps
running. The chat shows light colors, with Claude in
its light color theme, mapped onto dark ones while the board shows
its dark color theme. All its colors are quantized onto a toned
palette of the dim and accent colors of the board (see
`board.web.color.*` resp. `board.tui.color.*`), so the agent tool
matches the color scheme of the board.

The button bar above the chat sends keystrokes to the agent tool,
without taking the keys from the chat: `⎋ ESC` sends `Escape` (interrupting
the running turn), and `⏻ EXIT` sends `/exit`, `↻ REBOOT`
sends `/ase-task-reboot --ground`, `⌕ RESEARCH` sends
`/ase-task-research --refine`, `✎ EDIT` sends
`/ase-task-edit --quiet --interactive`, `⁇ GRILL` sends
`/ase-task-grill --until MUST --force`, `✓ LINT` sends
`/ase-task-lint`, `⇲ CONDENSE` sends
`/ase-task-condense`, `≈ ESTIMATE` sends `/ase-task-estimate --force`, and
`▶ DRAFT` sends `/ase-task-implement --draft`, each followed by `Enter`.
Buttons not fitting into the width of the chat are left out for an
ellipsis `…`.

A chat with `claude` started by one of the boards takes its voice dictation
(given a sign-in with a Claude.ai account and, on Linux, a sound device
or WSLg), unless it is disabled in the settings of `claude`. It uses the
microphone of the machine of the *ASE* service and the `language` setting
of `claude`, and runs in the mode of its `voice.mode` setting, as of the
start of the chat:

- `tap` (default):
  `Space` in an empty prompt starts the dictation, and `Space` again stops
  it and sends the text (if it has at least three words, else it is just
  inserted).

- `hold`:
  The dictation runs while `Space` is held, even if the prompt is not
  empty, and its text is just inserted (unless the `voice.autoSubmit`
  setting of `claude` is enabled).

The microphone button (web board) resp. the button `●` (terminal board) in
the button bar is clicked in both modes, once for starting the dictation
and once for stopping it. Meanwhile it shows the pulsing dot of the active
tasks, and is lit while the chat records. For the first seconds of the
recording, a notice in place of the key hints of the task (resp. in the
status line for a board chat) tells how to end it. In the mode `tap`, the
button does the same as `Space`, and is dimmed while the prompt is not
empty, except for resuming a recording which stopped by itself at the end
of its still unedited text.

In the mode `hold`, the button holds `Space` on its own until it is clicked
again. It also releases it on a key typed into the chat, on another button
of the chat, on closing the chat, once the prompt is not shown anymore
(like in a dialog of `claude`), once the browser tab is hidden (web board),
and after 2 minutes.

If `~/.claude/keybindings.json` binds `voice:pushToTalk` (in the context
`Chat`) to another key, like `meta+k`, both the chat and the button use
that one instead of `Space`, once the chat is shown again. The button is
not offered if the action is unbound, or bound to a key sequence or a
special key (like `F5`).

An image (PNG, JPEG, GIF, or WebP) in the clipboard pasted, or an image
file dropped, into the chat is stored by the *ASE* service until its end,
and its path is given to the agent tool, which attaches the image (web
board).

A click on (resp. a tap on) a link in the chat opens it in a new tab of
the browser (web board).

The button `◧` in the button bar places the chat beside the task plan
in a wide task dialog, resp. the button `⬓` below it again, remembered
in the browser, as does `X` while the task dialog has the keys and the
chat is shown, unless the browser window is too narrow (web board).
Dragging the bar between the task plan and the chat resizes both,
remembered in the browser, too. In both boards, `+` resp. `-` grows
resp. shrinks the task plan against the chat (its height above, its
width beside the chat), and `0` resets both, while the task dialog has
the keys, and `Alt`+`+` resp. `Alt`+`-` (resp. `Option`+`+` resp.
`Option`+`-`, also with `=` for `+`) grows resp. shrinks the chat while
it has the keys, where the terminal board remembers the placement and
both sizes for the project (shared by all terminal boards of the user).

The shown part of the task plan resp. attachment is indicated in the
bottom-right corner of the plan: as `[ lines` *x*`–`*y* `of` *n* `]`
in the bottom border of the plan in the terminal board, resp. as
`[` *x*`–`*y*`% ]` of the document height in the web board.

In the terminal board, the chat runs in the *chat pane*: a terminal
emulated within the task dialog, for the agent tool in a
pseudo-terminal session of the *ASE* service, which hence requires the
same as a detachable chat (the optional dependency `node-pty` and a
`project.service.auth` other than `none`), else `x` is refused with a
notice naming the reason. Like the web board, the terminal board starts
the chat through the *ASE* service, so the chat runs in the same light
theme in both, whose colors the terminal board maps onto dark ones on
a terminal with a dark background. The plan editor of `e` and `N` runs in the *editor
pane*, a text editor within the task dialog (resp. the window of a new
task), like the Markdown editor of the web board. Closing the task
dialog suspends the chat, while a running editor keeps it open until it
is quit.

The editor pane edits the plan with the key bindings of
`board.tui.editor.keymap`: by default the ones of VS Code
(`Ctrl`+`S` writes, `Ctrl`+`Q` quits, after asking to write a
modified text), else the ones of Vim (`:w`, `:q`, `:wq`, `:q!`) resp.
Emacs (`C-x C-s`, `C-x C-c`), with the keys shown in its status line.
Quitting saves the last written text, while quitting as failed (like
`:cq` of Vim) saves nothing.

A pane takes all keys while it has the focus (framed by thick lines in
the signal color), except these: `Alt`+`Y` (resp. `Option`+`Y`) moves
the focus between the task dialog (resp. the editor pane replacing its
plan) and the chat pane, as does a click into them; `Alt`+`X` and
`Alt`+`+`/`-` in the chat pane suspend resp. resize the chat; and
`Shift`+`PgUp`/`PgDn` (resp. the mouse wheel, unless the program
reports the mouse) scrolls the scrollback of the chat pane. The buttons
of the button bar never take the focus. The panes show no inline
images.

### Task Sketch

`s` (or, in the web board, the button `▢` in the header of the task
dialog, absent while the task plan is edited or the chat has the focus,
resp. `✎` right of the tabs on the sketch tab, then `✕` for leaving it)
shows the *task sketch* of a task: a drawing board for sketches of the
task. All pages of the sketch share one tab `▶ sketch` of the task
dialog, which shows them one below the other, each with its fields
(like `Desc: #<n>`). `s` selects this tab and shows the sketch on its
last page, else, for a task without sketch pages, on an empty page added
to the sketch, whose attachment is removed again if the page is still
blank once the sketch is closed resp. opened the next time.

The terminal board opens the sketch in the default browser (the notice
names its URL, also if no browser could be opened), while the web board
shows it in place of the page previews of this tab, with the task
dialog widened to nearly the entire window, until it is closed by `▢`,
`✕`, another tab, or by `ESC` resp. `s` as long as the sketch itself does
not have the keys (which it takes by a click into it).

The task sketch requires the tool `sketchbook` of *SketchBook* 1.0.0 or
newer (accessed only through its commands `open`, `create`, `info`, and
`export` with `--json` and `--project-dir`) on the host of the *ASE*
service, and, for a task with attached sketch pages, its book
`sk://project/task-<id>`. Else the sketch is read-only: `s`, its key
hint, and its buttons are not offered, and the sketch tab is marked
`(RO)`, while its attached pages are still shown. The sketches are kept below
`.sketchbook/` of the project. The web board reaches the sketch through
a proxy below the path `/sketchbook/` of the *ASE* service, so the
*SketchBook* service may listen on any address and needs no further
configuration. The sketch stays pinned to the book of the task, i.e.,
it offers no way to the dashboard of *SketchBook*.

The drawn pages of a sketch are attached to the task as SVG images,
one attachment per page, the next time the sketch is opened (in the web
board also once it is closed), shown in the tabs of the task dialog and
available to the agents working on it. Blank pages (except a just added
one) and pages beyond 512 KiB in total are not attached. A sketch
belongs to the working copy it was drawn in, so drawing the same task
in two of them makes the last attached one replace the other.

### Task Files

The *files* of a task (see `ase-task-file`(1)) share one tab
`▶ files` of the task dialog, listing their name, size, MIME type,
modification time, and description. `u` (web board: also the button `⇪`
in the header of the task dialog) uploads a file to the task, which
replaces the file of the same name, if it exists (after a confirmation
in the web board).

In the web board, files are uploaded from the file picker of the browser
or by dragging them onto the files tab, under their local name with
every run of other characters than letters, digits, `.`, `_`, and `-`
replaced by `-`. Each file of the files tab has its buttons `⇩`
(download), `⇪` (replace by a picked file), and `✕` (delete, after a
confirmation).

In the terminal board, `u` asks for the path of a local file (relative
to the current directory, with a leading `~` for the home directory),
stored under its local name like in the web board. On the files tab,
`↑`/`↓` select a file, `U` replaces it by a local file of an asked path,
`o` downloads it into the current directory (never overwriting a local
file), and `d` deletes it, after a confirmation.

### Task Stats View

The third view *task stats* shows the statistics of the tasks matching the
`filter:` field (all tasks if empty), refreshed on every change of the
tasks, within the time range selected by the buttons `total` (all
tasks, with the number of days since the creation of the oldest
task), `within last 30 days`, and `within last 7 days` on its top
(selected via `←`/`→` or a click, initially `total`):

- `Tasks per State`: a column chart with the number of tasks of each
  state of the task lifecycle model, labeled by the state, below by the
  effort of its estimated tasks (blank without any), and below by its
  phase (of its lane), in the colors of the lanes, and with
  the `total tasks:` line below it. An effort is the sum of the
  representative human minutes of the effort sizes of the tasks on the
  scale `project.task.effort.scale` (see `ase-config`(1)), shown in
  minutes below one hour, else in hours, where the explicit epics carry
  no effort of their own.
- `Throughput` (besides `Tasks per State`): a column chart with the
  number of tasks finished (in a terminal state other than `CANCELLED`)
  in each of the last 12 weeks (a quarter, ending with the current
  week), labeled by the ISO week number and, below, by the total and
  average number of finished tasks per week. As the time of the
  completion of a task is not tracked, its `Modified:` frontmatter key
  is taken instead, so the throughput is just an approximation. It
  always covers the last 12 weeks, independent of the time range.

  Below it, the `forecast:` line shows the number of all unfinished
  tasks (*work-in-progress* and *open*, independent of the time range)
  and the number of weeks to finish them at the average throughput of
  the last 12 weeks, `n/a` without any finished task within them.
- `Task Progress`: one stacked bar of the *cancelled* tasks, the
  *finished* tasks (in a terminal state other than `CANCELLED`), the
  tasks *work-in-progress* (`wip`, in an active state, like `PLANNING` or
  `IMPLEMENTING`), and the *open* tasks (in any other state, like
  `DRAFTED`, `PLANNED`, or `STALLED`), each with its number and share.
- `Open Tasks` (besides `Task Progress`): one stacked bar of the open
  tasks, split into the *ready* tasks (all predecessors in a terminal
  state, or none at all) and the *blocked* tasks (any predecessor in
  another state, including the implicit predecessors of an epic),
  each with its number and share. The readiness is determined against
  all tasks, independent of the `filter:` field, as a predecessor
  hidden by the filter blocks a task nevertheless.
- `Usage`: bars of the total accumulated usage of the tasks (see
  `ase-task-assign`(1) and `ase-agent`(1)) by its `time` (AI request,
  human, and real time, in minutes below one hour, else in hours), its
  `token` (all tokens, stacked by the cache read, cache write, input,
  and output tokens), and its `cost` (AI and human costs, in USD), with
  the bars of a column scaled to the maximum of the column.
- `Effort` (besides `Usage`): a column chart with the
  number of estimated tasks of each effort size, from the smallest
  (`XS`) to the largest (`XL`), where the explicit epics carry no
  effort of their own, and with the `estimated:` line below it, the
  number of the estimated and of all tasks.
- `Top-5 Tasks`: a table of the (up to) five tasks of the highest usage, ranked
  by their total (AI and human) costs and then by their input and
  output tokens, with the columns `Task Id` (inverse behind `≡`, in the
  color of its lane), `Task Title` (cut with an ellipsis if too long),
  `Total Share` (a bar of its share of the total costs of all tasks,
  resp. of their input and output tokens without any costs), `Cost`,
  and `Token` (as *input* `▷` *output*, with the uncached input tokens,
  i.e., without the cache read and write tokens).
- `Finished Tasks` (besides `Top-5 Tasks`): the average (`⌀`) AI costs,
  human costs, and AI tokens (as *input* `▷` *output*, like in
  `Top-5 Tasks`) per finished task (the usage of the finished tasks
  divided by their number, including the finished tasks without any
  usage), and the *lead time* (the time from the `Created:` to the
  `Modified:` frontmatter key) of the finished tasks as its median
  (`lead (median)`) and its 85th percentile (`lead (p85)`), in minutes
  below one hour, in hours below two days, else in days, each `n/a`
  without any finished task.

  Like the throughput, the lead time is just an approximation, and
  median and percentile are robust against single outlier tasks.
- `Efficiency` (besides `Finished Tasks`): the *AI/HR time ratio* (the
  AI request time per human time, i.e., the higher, the more AI work
  per attended human minute) and the *AI/HR cost ratio* (the AI costs
  per human costs), each `n/a` without any human time resp. costs (as
  booked by the agents, see `ase-agent`(1)), and the *AI cache hit ratio*
  (the share of the cache read tokens of all input tokens, i.e., of the
  cache read, cache write, and uncached input tokens, the main lever on
  the AI costs), `n/a` without any input tokens.

Within the last 30 or 7 days, a task counts only if the period from
its `Created:` to its `Modified:` frontmatter key overlaps with the
time range, and the usage of a task counts only with the overlapping
part of the period from the `Created:` to the `Modified:` key of its
usage attachment (i.e., the times of its first and last booking). As
the usage attachment does not track when the usage accrued, the usage
is taken as being evenly spread over this period, so the usage within
these time ranges is just an approximation.

Without any usage attachment of the tasks within the time range (e.g.,
as the AI usage accounting is disabled, see `telemetry.enabled` in
`ase-config`(1)), `Usage` and `Top-5 Tasks` show the hint `no tracked
usage data available (see telemetry.enabled)` instead, and `Finished
Tasks` shows `n/a` for its averages, while the lead times are kept.

### Agent Logs View

With an agent relay (see `project.relay.url`), the boards additionally
follow the running agents (see `ase-agent`(1)) live in the view
*agent logs*: a master/detail view, with the framed master list `Agents` on
the left, showing each agent as a card with its name (inverse, behind
a `⚉`), a pulse on its top border while busy (resp. a circle while
waiting), and the fields `kind:` and `mode:` of its operation (or
`none` without a mode), and `task:` with the ids of the tasks it is busy
with (else `none (waiting)`).

The framed pane `Operation` on the right shows the operation of the
selected agent: its one-line title (in bold) and its brief description
(word-wrapped and cut after six lines), as given by its definition (see
`--title` and `--description` in `ase-agent-adhoc`(1)).

Two equally wide framed panes below it show the selected agent:
`Process` with its `host:`, its process id `pid:`, its user id and user
name `uid:` (e.g. `501 (rse)`), and its current working directory `cwd:` (cut at its
start if too long), where `uid:` and `cwd:` are `n/a` for an older agent
not reporting them, and `Accounting` with `uptime:`, the duration since its
start, `heartbeat:`, the age of its latest heartbeat, and `usage
(total):` resp. `usage (last job):`, its usage of the agent tool in
total since its start
resp. by its last finished job, each as wall time, output tokens, and
costs in USD (e.g. `12m, 9.2k tok, $3.41`, with `n/a` for what the agent
tool does not report, and `none` before the first finished job).

The framed detail view `Recent Log Entries` below them shows
the recent processing log lines of the selected agent, each with its
full timestamp, the id of its task (if any), and its level and content
(warnings and errors in the signal color), broken onto multiple rows
instead of being cut. The detail view follows the bottom of the log
while not scrolled up. When the selected agent vanishes, its neighbor
is selected instead.

The information line shows the selected agent and the title of its
operation (if any). Without an agent relay,
the agent logs view is skipped (in the web board: without a fleet
configuration, too).

An agent stopping vanishes from the board immediately, while an agent
missing its heartbeat vanishes after 30 to 35 seconds. A relay
connection without any traffic for 15 to 30 seconds (e.g. after a
network partition) is detected, reported as disconnected (dropping the
shown agents), and re-established.

### Fleet in the Agent Logs View (web board only)

The agent logs view also lists the agents of the fleet configuration
`.ase/fleet.yaml` of the project (see `ase-agent-fleet`(1)), without an
agent relay and while the fleet does not run, and follows the changes of
the configuration and of the fleet. The board manages this file only: a
fleet run with another configuration file is shown as running, but never
as changed.

The line `fleet:` above the cards shows whether the fleet runs (or
restarts), how many of its configured agents are active (e.g., `5 of 9
agents active`), whether `fleet.yaml` was modified since the fleet
loaded it (as a change applies at the next fleet start), and the error
of the configuration, if invalid (then without the count), in the signal
color. Each card shows its state besides its name:

- `running`: the agent runs.
- `restarting`: the agent is a member of the running fleet, which
  restarts it after its exit.
- `configured`: the agent has an active section, but is no member of the
  running fleet, so it starts at the next fleet start.
- `stopping`: the agent is a member of the running fleet, but has no
  active section, so it stops at the next fleet restart.
- `inactive`: the agent has a commented-out section or is an available
  agent kind not configured at all. Its card is dimmed.

An agent running on another host or outside of the fleet has a card of
its own, showing just `running`, as have agents of the same name on
different hosts. The running and configured agents are listed first,
then the stopping and the inactive ones. The framed pane `Fleet
Section` above `Process` and `Accounting` shows the section of the
selected agent in the configuration: its `kind:`, `mode:`, `section:`,
`parallel:`, and `model:` (`default` if not given), its parameters, and
its `prompt:` and `followup:` prompts with the skill and the arguments,
each followed by the argument hint of the skill, and the error of the
agent, if any, in the signal color. A definition in a TypeScript or
JavaScript file is not run by the board, so the pane notes that it is
checked at the fleet start only. The panes `Process` and `Accounting`
show `not running` for an agent not running.

The button `activate` resp. `deactivate` in the head of each card (or
`a` for the selected agent) activates resp. deactivates the agent: the
board comments out its section in the configuration file resp.
uncomments its commented-out section (or adds a section for an agent
kind not configured yet), keeping all comments, but only if the
resulting configuration is valid, else it shows the error and leaves the
file untouched. Like the chats, it requires the authentication of the
service (see `ase-service`(1)). A change applies at the next start of
the fleet.

The button `start fleet` resp. `restart fleet` in the line `fleet:` (or
`F`) starts the fleet with the configuration file, resp. restarts the
running one, after a confirmation naming the busy agents of a restart. A
start waits until the fleet is ready and shows the error of a failure,
while a restart, which can take long, is run in the background and
followed in the line `fleet:`, which shows `restarting` meanwhile, where
every further start or restart is refused. The failure of the last start
or restart stays in the line in the signal color until the next one
succeeds. An invalid configuration is refused at once with its error
(the button is muted), and so are a restart of a fleet run with another
configuration file and a configuration running the fleet in the
foreground. Like the chats, it requires the authentication of the
service (see `ase-service`(1)).

The title of the detail view shows `Recent Log Entries | Definition`,
both parts clickable (or `d`), switching it between the agent log and
the read-only definition of the selected agent, which stays shown while
selecting other agents. The definition shows its sources as small tabs
(selected by a click or `Tab`), followed by `read-only`, and the text of
the selected one below: `fleet.yaml › <section>`, the lines of the
section of the agent as in the configuration file (for an inactive agent
its commented-out lines, with the token of an agent relay URL redacted),
`kind <kind>`, the definition of its agent kind (the text of its
definition file, or the definition of a built-in kind as YAML, resp. a
note for a definition in a TypeScript or JavaScript file), and
`skill <name>`, the frontmatter of the skill of its prompt, each only if
available.

### Agent Graph View

With an agent relay, the boards additionally show, after the agent logs
view, the last view *agent graph*: like the task graph view, but with the
running agents as their agent cards (with the same fields as in the
agent logs view), plus the lifecycle states referenced by these agents as
state boxes. An edge from a state to an agent card shows a state the
agent observes (its incoming states), a dashed edge a state the `After:`
predecessors of its tasks have to reach first (its gate), and an edge
from an agent card to a state a state the agent writes (its success,
failure, and verdict states). The cards of the agents operating in the
same activity state (e.g. `IMPLEMENTING`) are drawn within a dashed
container labeled with this state (behind a `◉`), while unclaimed phase
agents (e.g. `estimator --mode phase`) and request agents (e.g.
`editor`) are drawn outside of any container, the latter without any
edges. The agent graph is laid out top to bottom: the request agents
in a row on top, below them the lifecycle states in the grid of the
task lanes view, i.e., per phase as a column, the entry states, then
the active states (the containers, plus the unclaimed phase agents),
and then the parking states. Several running agents of the same kind
and mode are merged into one card, with their number behind a `×` in
its name and the union of the tasks they are busy with.

The information line shows the selected agent card with its incoming,
activity, written, and gate states (resp. the name of its requests),
resp. the selected state with the agents observing, writing, and gating
on it. The states are announced by the agents themselves, so agents and
agent relay have to be of the same *ASE* version. Without an agent
relay, the agent graph view is skipped.

### Board Chats View

Where the pseudo-terminal sessions of the *ASE* service are enabled
(a `project.service.auth` other than `none`, see `ase-chat`(1)), the
boards show, as their last view, the *board chats* view: one tab
`❯` *name* per running *board chat*, a chat with `claude` not bound to
a task, for coordinating the project, its tasks, and its agent fleet.
Each runs in a detachable session shared by all boards, and its button
bar offers only `⏻ EXIT`, `⎋ ESC`, and the dictation (see **Task Chat**). The button `＋ new chat`
(`+ new chat` in the terminal board) asks for the name of a board chat
and starts it, resp. selects it if it runs already.

In the terminal board, the shown board chat runs in the chat pane (see
**Task Chat**) below the tabs, filling the view. Entering the view shows
the last shown board chat (else the first one), if it still runs, but
without giving it the keys, and leaving the view suspends it.

## OPTIONS

- \[`-h`|`--help`\]:
  Show usage information and exit.

- \[`-w`|`--web`\]:
  Serve the web board through the *ASE* service of the project, print
  its URL (for another browser), open it in the default browser, and
  exit (see **Web Board**).

- \[`--no-open`\]:
  With `--web`, only print the URL of the web board, without opening
  it in the default browser.

- \[`-T`|`--task` *id*\]:
  Show only the task dialog of the task *id* instead of the board, as a
  viewer and watcher of the task (see **Task Viewer**).

## KEYS

The following keys are supported by the terminal board (and, unless
noted otherwise, equally by the web board). The keys `D`, `E`, `N`,
`R`, `T`, `A`, `M`, `C`, `V`, and `X` are also accepted as `Shift` with
the lower-case letter under the kitty keyboard protocol. Both boards
notice each performed and each cancelled action in their status line
(resp. the task dialog), until the next key, resp. for 5 seconds. While a
popup (or the busy popup) is open, it takes all keys, also `Alt`+`Y`,
except `Ctrl`+`C`, which quits the terminal board in any case.

### Every View

- `v`: Cycle the view: task lanes, task graph, task stats, (with an
  agent relay) agent logs and agent graph (the web board also shows the
  agent logs with a fleet configuration), and (with pseudo-terminal
  sessions) board chats.
- `V`: Cycle the view backward.
- `/`: Focus the `filter:` field (not in the agent logs, agent graph,
  and board chats views).
- `?`: Hide or show the key hint lines (persisted); while hidden, the
  information line ends with `?: show key hints`.
- `L`: Cycle the color theme through `auto`, `light`, and `dark`,
  overriding `board.web.theme` in the current browser until cycled back
  to its value (web board only).
- `U`: Copy a login URL with a fresh one-time nonce (valid for 10
  minutes) into the clipboard, for logging in another browser (web
  board only).
- `D`: Delete the selected task, after a confirmation (not in the
  task stats, agent logs, agent graph, and board chats views).
- `T`: Transfer the selected task to another state via the transfer
  popup (not in the task stats, agent logs, agent graph, and board chats
  views).
- `A`: Assign the selected task via the assign popup (not in the
  task stats, agent logs, agent graph, and board chats views).
- `E`: Request the edit of the selected task by a prompt (not in the
  task stats, agent logs, agent graph, and board chats views).
- `R`: Request the selected task by a prompt under a request name (not
  in the task stats, agent logs, agent graph, and board chats views).
- `x`: Chat about the selected task with the agent tool (not in the
  task stats, agent logs, agent graph, and board chats views). See
  **Task Chat**.
- `M`: Disable or enable the mouse support (terminal board only).
- `q`, `Ctrl`+`C`: Quit (terminal board only).

### Task Lanes View

- `↑`/`↓`: Select the previous/next card of the phase (within a
  collapsed phase, the previous/next lane).
- `←`/`→`: Select the card of the same lane in the previous/next phase.
- `PgUp`/`PgDn`: Select the upper/lower lane of the phase.
- `Home`/`End`: Select the first/last card of the lane.
- `Tab`/`Shift`+`Tab`: Step through the lanes of the expanded phases
  lane row by lane row, wrapping around the board.
- `⏎`: Open the task dialog of the selected task.
- `e`: Edit the selected task plan in the plan editor of its task
  dialog.
- `N`: Create a new task.
- `SPACE`: Pick up the selected task, resp. drop the picked-up task
  onto the selected lane (dropping it onto its own lane cancels).
- `ESC`: Cancel the move of a picked-up task.
- `m`: Minimize or maximize the selected lane (persisted).
- `c`: Collapse or expand the selected phase (persisted).
- `C`: Collapse the lane row of the selected lane, i.e., the lanes at
  the same position in all expanded phases, resp. expand it again if
  all its lanes are collapsed already (persisted).
- `g`: Grow the selected lane to the full board (only a maximized lane
  of an expanded phase), resp. shrink it back again.
- `+`, `-`: Increase or decrease the height of the selected lane (only a
  maximized lane of an expanded phase) by taking it from, resp. giving it
  to, its nearest maximized lower neighbor lane (without one, its nearest
  maximized upper one), in steps of one line (terminal board) resp. about 45
  pixels, snapped onto a grid of 30 pixels (web board) (persisted).
- `0`: Reset the lane heights of the phase of the selected lane (persisted).
- `t`: Cut the card titles onto a single line, resp. wrap them onto at
  most three lines (persisted).

### Grown Lane

- `↑`/`↓`/`←`/`→`: Select the card above/below/left/right in the grid.
- `PgUp`/`PgDn`: Select the card a page of rows above/below.
- `Home`/`End`: Select the first/last card.
- `g`, `ESC`: Shrink the lane back again.
- `⏎`, `e`, `N`, `SPACE`, `t`: As in the task lanes view.

### Task Graph View

- `↑`/`↓`/`←`/`→`: Select the nearest task in the direction of the arrow.
- `⏎`: Open the task dialog of the selected task.
- `e`, `N`, `t`: As in the task lanes view.
- `s`: Hide or show the standalone tasks, i.e., the tasks without any
  predecessors and successors (persisted).
- `+`/`-`/`0`: Zoom in, out, resp. reset the zoom (web board only).

### Task Stats View

- `←`/`→`: Select the previous/next time range (`total`, `within last
  30 days`, or `within last 7 days`).

### Agent Logs View

- `↑`/`↓`, mouse click: Select the previous/next agent, resp. the
  clicked one.
- `Shift`+`↑`/`↓`, mouse wheel: Scroll the log of the detail view
  (resp. its definition) by one line resp. some lines.
- `PgUp`/`PgDn`: Scroll the log of the detail view (resp. its
  definition) by one page.
- `Home`/`End`: Scroll to the top/bottom of the log of the detail view
  (resp. its definition), where scrolling down to the bottom of the log
  follows it again.
- `a`: Activate resp. deactivate the selected agent, if it has a section
  (web board only). See **Fleet in the Agent Logs View**.
- `F`: Start the fleet, resp. restart the running fleet, after a
  confirmation (web board only). See **Fleet in the Agent Logs View**.
- `d`: Toggle the detail view between the log and the definition of the
  selected agent (web board only). See **Fleet in the Agent Logs View**.
- `Tab`: Select the next source of the definition, around, while it is
  shown (web board only). See **Fleet in the Agent Logs View**.

### Agent Graph View

- `↑`/`↓`/`←`/`→`, mouse click: Select the nearest agent card or state
  in the direction of the arrow, resp. the clicked one, where the edges
  of the selection are highlighted, and the information line of a
  selected state shows the agents observing, writing, and gating on it.
- `⏎`, mouse double click: Show the agent logs view with the agent of the
  selected card (of a merged card: its oldest agent) selected.
- `+`, `-`, `0`, mouse wheel: Zoom in, out, resp. reset the zoom (web
  board only), where dragging the background scrolls the agent graph.
- `PgUp`/`PgDn`, `Home`/`End`, mouse wheel: Scroll the agent graph by
  a page, resp. to its top/bottom (terminal board only).

### Board Chats View

- `←`/`→`, click onto a tab: Select the previous/next board chat, showing
  it without giving it the keys.
- `n`, click onto `＋ new chat` resp. `+ new chat`: Open the popup naming a new board chat
  (`⏎` starts it and gives it the keys, `ESC` cancels).
- `x`: Suspend the shown board chat, resp. show the last shown one
  (restarting it, if it ended), else the first one (terminal board only).
- `⏎`: Give the keys to the shown board chat, resp. show one like `x`
  (terminal board only).
- `Alt`+`Y`, `Alt`+`X`: Move the keys between the view and the shown
  chat, resp. suspend it. See **Task Chat**.

### Task Dialog

- `←`/`→`, `Tab`/`Shift`+`Tab`: Select the previous/next tab.
- `↑`/`↓`: Scroll the content.
- `PgUp`/`PgDn`: Scroll the content by one page.
- `e`: Edit the task plan.
- `s`: Show the sketch of the task (web board: resp. hide it again).
  See **Task Sketch**.
- `u`: Upload a file to the task. See **Task Files**.
- `↑`/`↓`, `U`, `o`, `d`: On the files tab, select a file, replace,
  download, resp. delete it (terminal board only). See **Task Files**.
- `#`: Clear the diff of the last change of the task plan.
- `Alt`+`X`: Suspend the chat while it has the keys. See **Task Chat**.
- `X`: Place the shown chat beside resp. below the task plan. See **Task Chat**.
- `+`/`-`/`0`: Grow, shrink, resp. reset the task plan against the chat.
  See **Task Chat**.
- `Alt`+`+`/`-`: Grow resp. shrink the chat while it has the keys.
  See **Task Chat**.
- `?`: Hide or show the key hints of the task dialog (persisted, shared
  with the key hint lines of the board); the terminal board fills them
  into as many lines as needed (at least two, at most four).
- `Alt`+`Y`: Move the focus between the task dialog (resp. its editor)
  and the chat. See **Task Chat**.
- `Shift`+`PgUp`/`PgDn`: Scroll the scrollback of the focused pane
  (terminal board only). See **Task Chat**.
- `D`, `T`, `A`, `E`, `R`, `x`, `M`, `L`: As in every view.
- `⏎`, `ESC`: Close the task dialog (also a click beside it, except in
  the task viewer, while its task plan is edited refused by the terminal
  board resp. confirmed first by the web board if changed).

### Filter Field

- *character*: Extend the filter query (applied live; web board: edit
  it freely).
- `Backspace`: Remove the last character of the filter query (terminal
  board).
- `⏎`: Keep the filter query and leave the field.
- `ESC`: Clear the filter query and leave the field.

### Prompt Popup

- *character*: Insert the character (also pasted text) at the cursor,
  where the request name takes only lower-case letters (upper-case ones
  are lowered), digits, and dashes.
- `⏎`: Request the edit resp. the request (on the request name field:
  switch to the prompt; on a button: press it, also a click onto it).
- `Shift`+`⏎`, `Alt`+`⏎`, `Ctrl`+`J`: Insert a line break (terminal:
  `Shift`+`⏎` only under the kitty keyboard protocol, `Alt`+`⏎` only
  under the kitty keyboard protocol or where the terminal sends it as
  `ESC`+`⏎`, e.g. with "Option as Meta" on macOS, and `Ctrl`+`J` in
  every terminal; web: `Shift`+`⏎` and `Alt`+`⏎` only).
- `←`/`→`: Move the cursor by one character (on a button: switch
  between the request and cancel buttons).
- `SPACE`: On a button, press it.
- `Home`/`End`: Move the cursor to the start/end of the prompt (web:
  of its line).
- `Backspace`/`Delete`: Remove the character before/at the cursor (on
  the request name of the terminal board, which has no cursor: both
  remove its last character).
- `Tab`/`Shift`+`Tab`: Switch to the next/previous field: the request
  name (`R` only), the prompt, and the request and cancel buttons
  (terminal board: also a click onto a field; web: by the regular
  focus switching).
- `↑`/`↓`: Cycle through the suggested request names of the drop-down,
  which offers the names containing the typed request name, while on
  the request name (`R` only; also a click onto a name picks it).
- `ESC`: Cancel, keeping the prompt as a draft for the task (also a
  click outside of the popup).

### Transfer Popup

- `↑`/`↓`: Select the previous/next reachable state.
- `⏎`: Transfer the task into the selected state (also a click onto it).
- `ESC`: Cancel (also a click outside of the popup).

### Assign Popup

- *character*: Extend the assignee (web board: edit it freely), where a
  comma is dropped, as an assignee is a single name.
- `Backspace`: Remove the last character of the assignee (terminal board).
- `↑`/`↓`: Cycle through the suggested assignees of the drop-down (on
  the assignee).
- `Tab`/`Shift`+`Tab`: Switch to the next/previous field: the assignee,
  and the `assign` and `cancel` buttons (terminal board: also a click
  onto the assignee).
- `←`/`→`: On a button, switch between the `assign` and `cancel` buttons.
- `⏎`: Assign the task to the assignee (on a button: press it; also
  `SPACE`, and a click onto a button, resp. onto a suggested assignee to
  assign it at once).
- `ESC`: Cancel (also a click outside of the popup).

### Deletion Confirmation

- `y`: Delete the task (resp. start or restart the fleet, in the web
  board).
- `n`, `ESC`: Cancel (also a click outside of the popup).
- `←`/`→`, `Tab`: Switch between the `delete` (resp. `start` or
  `restart`) and `cancel` buttons.
- `⏎`, `SPACE`: Press the selected button (default: `cancel`; also a
  click onto a button).

### File Confirmation

Deleting a file (and in the web board, replacing a file by an upload)
asks first, like a task deletion.

- `y`: Delete resp. replace the file.
- `n`, `ESC`: Cancel (also a click outside of the popup).
- `←`/`→`, `Tab`: Switch between the buttons.
- `⏎`, `SPACE`: Press the selected button (default: `cancel`; also a
  click onto a button).

### File Popup

The terminal board asks for the path of the local file to upload by this
popup (see **Task Files**).

- *character*: Extend the path.
- `Backspace`: Remove the last character of the path.
- `⏎`: Upload (resp. replace) the file.
- `Tab`/`Shift`+`Tab`, `←`/`→`: Switch between the path and the buttons.
- `ESC`: Cancel (also a click outside of the popup).

### Draft Confirmation

The terminal board offers the draft of a task plan which failed to save
by this popup before editing (where the web board offers it by a notice
with the buttons `restore` and `discard` in its task plan editor).

- `y`: Restore the draft and edit it.
- `n`: Discard the draft and edit the current task plan.
- `ESC`: Cancel the editing, keeping the draft (also a click outside of
  the popup).
- `←`/`→`, `Tab`: Switch between the `restore` and `discard` buttons.
- `⏎`, `SPACE`: Press the selected button (default: `restore`; also a
  click onto a button).

## CONFIGURATION

The following configuration keys (on scope `user` or `project`, see
`ase-config`(1)) customize the boards:

- `board.tui.color.dim`, `board.tui.color.normal`,
  `board.tui.color.accent`, `board.tui.color.signal`:
  The colors of the four color roles of the terminal board (default:
  `grey`, `default`, `blue`, and `red`), each either `default` (the
  foreground color of the terminal), a color name, `#rgb`, `#rrggbb`,
  `ansi256(`*n*`)`, or `rgb(`*r*`,`*g*`,`*b*`)`, served by the *ASE*
  service like the colors of the web board.

- `board.tui.editor.keymap`:
  The key bindings of the task plan editor of the terminal board:
  `default` (the ones of VS Code), `vim`, or `emacs` (default:
  `default`).

- `board.web.color.dim`, `board.web.color.normal`,
  `board.web.color.accent`, `board.web.color.signal`:
  The base colors of the four color roles of the web board (default:
  `grey`, `black`, `blue`, and `orange`), each either `default` (the
  default base color of the role), one of the color names `black`,
  `grey`, `gray`, `brown`, `red`, `orange`, `yellow`, `green`, `teal`,
  `cyan`, `blue`, `purple`, or `magenta`, `#rgb`, or `#rrggbb`.

- `board.web.chat.ground`:
  The background of the chat terminal of the web board: `tinted` (light
  resp. dark blue) or `neutral` (white resp. near-black), in the light
  resp. dark color theme (default: `tinted`).

- `board.web.editor.keymap`:
  The key bindings of the task plan editor of the web board: `default`,
  `vim`, or `emacs` (default: `default`).

- `board.web.theme`:
  The color theme of the web board: `light`, `dark`, or `auto`, which
  follows the light or dark preference of the operating system resp.
  browser (default: `auto`).

- `project.relay.url`:
  The agent relay the *ASE* service receives the live presence of the
  agents from for the boards, as `ase://`*addr*`:`*port*\[`/`*token*\]
  resp. `ases://`*addr*`:`*port*\[`/`*token*\]\[`?insecure`\] for HTTPS
  (optionally without certificate verification), with the bearer token
  embedded, else from `$ASE_AGENT_RELAY_TOKEN`, else from
  `project.relay.token`, else of the locally started agent relay
  (default: none, i.e., without agent logs and agent graph views).

## ENVIRONMENT

- `ASE_TOOL`:
  The agent tool of the terminal board for `x` (default: the one of
  the environment of the *ASE* service, else `claude`).

- `ASE_AGENT_RELAY_TOKEN`:
  The bearer token of an agent relay URL without an embedded token
  (taken from the environment of the *ASE* service).

## FILES

- *per-user state directory*`/board/`*project-basename*`.yaml`:
  The display state of the terminal board of the user per project (`tui`), where the
  per-user state directory is described in **ase**(1): the shown `view`
  (`lanes`, `graph`, `stats`, `agents`, or `flow`), the `minimized` lanes, the
  `collapsed` phases, the `heights` of the resized lanes (as their weights
  within their phase), and whether the task `titles` are wrapped onto
  multiple lines, the key hint lines are shown (`keys`), and the graph
  shows the `standalone` tasks, and the layout of the `chat` pane (its
  `place` and the shares of the task plan `below` and `beside` it), plus
  the `drafts` of the task plans which failed to save (per task id, under
  the empty id for a new task).

  The display state of the web board is instead kept per project in the
  local storage of each browser, shared by all its tabs showing the web board.
  The file never holds task content. A `.ase/board.yaml` of older versions
  is no longer used and can be removed.

## EXIT STATUS

The command exits with status `0` once the terminal board is quit,
resp. the web board is opened, and with status `1` on any error (e.g.
an *ASE* service without the needed board functionality, no interactive
terminal for the terminal board, or an unknown task on `--task`).

## EXAMPLES

```sh
# show the interactive terminal board
$ ase task board

# show the web board in the browser
$ ase task board --web

# view and watch a single task in the terminal
$ ase task board --task T1
```

## SEE ALSO

`ase`(1), `ase-task`(1), `ase-task-store`(1), `ase-agent`(1),
`ase-agent-editor`(1), `ase-agent-relay`(1), `ase-service`(1),
`ase-config`(1), `ase-task-chat`(1).

## AUTHOR

Dr. Ralf S. Engelschall <rse@engelschall.com>
