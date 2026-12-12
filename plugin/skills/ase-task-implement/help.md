
##  NAME

`ase-task-implement` - Implement a Task Plan

##  SYNOPSIS

`ase-task-implement`
    [`--next`|`-n` *option*[`,`...]]
    [`--worktree`|`-w` *name*]
    [`--changeset`|`-c` `worktree`]
    [`--draft`|`-d`]
    [`--stateless`|`-S`]
    [*id*]

##  DESCRIPTION

The `ase-task-implement` skill implements the plan of a task. It loads
the plan, sets the task status to `IMPLEMENTING`, realizes all open
bullet-points of the plan (the ones marked `[ ]`, `[?]`, or `[/]`),
performs the checks of the `VERIFICATION (WHEN)` section once, marks the
done bullet-points as `[x]`, and sets the task status to `IMPLEMENTED`,
or to `STALLED` if a bullet-point is left open. A failing check is
reported through its open bullet-point, but not fixed in a loop. With
the task lifecycle model `solo`, the status is left untouched.

The change set is left uncommitted in the working copy (or in the
worktree of `--worktree`). With `--draft`, it is instead created in a
temporary worktree and stored only as the `draft` attachment of the
plan, for a review or a later `ase-task-integrate`.

##  OPTIONS

-   `--next`|`-n` *option*[`,`...]:
    Accepted for compatibility and ignored: the skill never asks for a
    next step and never chains into another skill.

-   `--worktree`|`-w` *name*:
    Implement in the Git worktree `.ase/worktree/`*name* on the branch
    *name*, instead of the current working copy. The worktree is created
    if it does not exist yet.

-   `--changeset`|`-c` `worktree`:
    Accepted for compatibility: `worktree` is the only supported change
    set location, besides the attachment of `--draft`.

-   `--draft`|`-d`:
    Store the change set only as the `draft` attachment of the plan and
    leave the working copy untouched.

-   `--stateless`|`-S`:
    Leave the task status untouched.

##  ARGUMENTS

-   *id*:
    The unique identifier of the task whose plan should be
    implemented. If omitted, the *current* task id is used.

##  SCENARIOS

-   You want a task plan turned into actual changes
-   You want a dry-run of the implementation as a reviewable draft
-   You want the implementation isolated in a Git worktree

##  EXAMPLES

Implement the current task plan in the current working copy:

```text
❯ /ase-task-implement
```

Implement the plan of the task `summary` in a Git worktree:

```text
❯ /ase-task-implement -w summary summary
```

Create only an implementation draft, without changing the status:

```text
❯ /ase-task-implement --draft --stateless
```

##  SEE ALSO

[`ase-task-edit`](../ase-task-edit/help.md), [`ase-task-integrate`](../ase-task-integrate/help.md),
[`ase-task-view`](../ase-task-view/help.md), [`ase-task-delete`](../ase-task-delete/help.md),
[`ase-task-prove`](../ase-task-prove/help.md).
