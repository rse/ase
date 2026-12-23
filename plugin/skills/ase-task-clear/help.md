
##  NAME

`ase-task-clear` - Clear a Task Plan

##  SYNOPSIS

`ase-task-clear`
    [`--help`|`-h`]
    [`--next`|`-n` *option*[,...]]
    [*id*]

##  DESCRIPTION

The `ase-task-clear` skill *clears* the implementation progress of an
existing task plan, so `ase-task-implement` can implement it again from
scratch -- usually after a previous implementation was discarded and
the plan was post-adjusted. It loads the current (or given) plan and:

-   resets the `[x]` (done), `[/]` (incomplete), and `[?]` (question)
    checkboxes of all bullet points to `[ ]` (todo), while the `[-]`
    (cancelled) and `[>]` (deferred) ones stay untouched,

-   removes all tags from its `Tags:` key, except the `grilled:`
    tags of `ase-task-grill` (dropping the key if no tag remains),

-   removes its *undelivered* change set attachments (like the
    implementation draft of `ase-task-implement --draft` and the
    candidates of `ase-task-implement --candidate`), its proof ledgers of
    `ase-task-prove`, and its candidate selection of `ase-task-compete`,
    while the *delivered* change sets stay, and

-   resets a `Status:` key not accepted by `ase-task-implement` to
    `PLANNED` (`enterprise` task lifecycle model) resp. `PLANNING`
    (`team` model), where the task lifecycle model permits it, and
    otherwise warns and leaves it untouched.

The plan is saved *only* when clearing actually changes it; otherwise it
is left untouched (including its `Modified:` frontmatter timestamp) and
reported as *already cleared*. The artifacts of the project are never
touched.

After clearing, the user is asked whether to stop or hand off to
`ase-task-edit` or `ase-task-implement` (optionally with `--draft`),
unless `--next` pre-selects this choice.

##  OPTIONS

-   `--next`|`-n` *option*[,...]:
    Automatically answer the user dialog for the next step. *option*
    is a single token or a *comma-separated chronological list* of
    tokens; the *first* token is consumed by this skill, and any
    remaining tokens are *forwarded* (via `--next`) to the downstream
    skill so an entire pipeline can be pre-scripted in one shot.
    Recognized tokens at this skill: `none` (default, interactive
    answer required), `DONE` (stop), `EDIT` (hand off to
    `ase-task-edit`), `IMPLEMENT` (hand off to `ase-task-implement`),
    or `DRAFT` (hand off to `ase-task-implement --draft`). Example:
    `--next IMPLEMENT` clears the plan and implements it again.

##  ARGUMENTS

-   *id*:
    The unique identifier of the task whose plan should be cleared.
    If omitted, the *current* task id is used.

##  SCENARIOS

-   You want a task plan implemented again from scratch
-   You discarded an implementation and want the plan checkboxes reset
-   You want a stale implementation draft removed from a plan

##  EXAMPLES

Clear the current task plan:

```text
❯ /ase-task-clear
```

Clear a specific task and implement it again:

```text
❯ /ase-task-clear --next IMPLEMENT hello
```

##  SEE ALSO

[`ase-task-implement`](../ase-task-implement/help.md), [`ase-task-edit`](../ase-task-edit/help.md),
[`ase-task-reboot`](../ase-task-reboot/help.md), [`ase-task-status`](../ase-task-status/help.md),
[`ase-task-view`](../ase-task-view/help.md).
