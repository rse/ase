
##  NAME

`ase-ship` - Ship a Change

##  SYNOPSIS

`ase-ship`
    [`--help`|`-h`]
    [`--squash`|`-s`]
    [*id*]

##  DESCRIPTION

The `ase-ship` skill delivers a change into your local target branch. A
change built from a plan is committed and merged, and its task is
finished. Without a built plan, the staged changes (or, if none are
staged, all changes) are committed with a crafted message, after you
have confirmed it.

It never pushes: publishing stays your decision.

##  OPTIONS

-   `--squash`|`-s`:
    Combine all commits of the branch of a task into a single one.

##  ARGUMENTS

-   *id*:
    The task whose change to ship. If omitted, the current task is used.

##  SCENARIOS

-   You want to deliver a checked change
-   You want to commit a small fix with a good message

##  EXAMPLES

Ship the change:

```text
❯ /ase-ship
```

Ship the branch of a task as a single commit:

```text
❯ /ase-ship --squash
```

##  SEE ALSO

[`ase-check`](../ase-check/help.md),
[`ase-tasks`](../ase-tasks/help.md),
[`ase-task-integrate`](../ase-task-integrate/help.md),
[`ase-repo-commit`](../ase-repo-commit/help.md).

