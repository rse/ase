
##  NAME

`ase-code-edit` - Edit Source Code

##  SYNOPSIS

`ase-code-edit`
    [`--mode`|`-m` `auto`|`craft`|`refactor`|`resolve`]
    [`--worktree`|`-w` *name*]
    [*query* | *issue-id*]

##  DESCRIPTION

The `ase-code-edit` skill edits the code base *directly* from a *query*,
in one shot and without any task plan. It reads the code related to the
query, applies the change in the style of the existing code, runs an
obvious lint or test command of the project once, and reports what was
changed. A failing check is reported, but not fixed in a loop.

##  OPTIONS

-   `--mode`|`-m` `auto`|`craft`|`refactor`|`resolve`:
    Hint whether the query crafts something new, refactors existing
    code, or resolves a problem. The default `auto` infers this from
    the query.

-   `--worktree`|`-w` *name*:
    Edit in the Git worktree `.ase/worktree/`*name* on the branch
    *name*, instead of the current working copy. The worktree is created
    if it does not exist yet.

##  ARGUMENTS

-   *query*:
    The free-text description of the wanted change. If omitted, the
    skill asks for it.

-   *issue-id*:
    The bare id of an issue reported by `ase-code-analyze` or
    `ase-arch-analyze`, like `P1`, which is then resolved.

##  SCENARIOS

-   You want a small change applied directly, without a task plan
-   You want an issue reported by an analyzer resolved
-   You want the change isolated in a Git worktree

##  EXAMPLES

Add a feature directly:

```text
❯ /ase-code-edit add a --verbose option to the CLI
```

Resolve the issue `P1` of a previous analysis:

```text
❯ /ase-code-edit P1
```

Apply a change in a dedicated Git worktree:

```text
❯ /ase-code-edit -w verbose add a --verbose option to the CLI
```

##  SEE ALSO

[`ase-task-edit`](../ase-task-edit/help.md), [`ase-spec-edit`](../ase-spec-edit/help.md),
[`ase-task-grill`](../ase-task-grill/help.md), [`ase-task-implement`](../ase-task-implement/help.md).
