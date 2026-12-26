
##  NAME

`ase-build` - Build a Planned Change

##  SYNOPSIS

`ase-build`
    [`--help`|`-h`]
    [`--branch`|`-b`]
    [*id*]

##  DESCRIPTION

The `ase-build` skill implements the plan of the current or given task.
By default, the change stays uncommitted in your working copy, so you
can look at it right away. With `--branch`, it is committed onto its own
Git branch `cs-`*id* instead, which `ase-check` and `ase-ship` then use
automatically. To have the plan built by the agent fleet instead, use
`ase-fleet`.

##  OPTIONS

-   `--branch`|`-b`:
    Build the change on its own Git branch.

##  ARGUMENTS

-   *id*:
    The task to build. If omitted, the current task is used.

##  SCENARIOS

-   You have a plan and want it implemented
-   You want to keep your working copy untouched by the change

##  EXAMPLES

Build the current task:

```text
❯ /ase-build
```

Build a given task on its own branch:

```text
❯ /ase-build --branch greet-name
```

##  SEE ALSO

[`ase-plan`](../ase-plan/help.md),
[`ase-fleet`](../ase-fleet/help.md),
[`ase-check`](../ase-check/help.md),
[`ase-task-implement`](../ase-task-implement/help.md).

