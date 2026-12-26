
##  NAME

`ase-tasks` - See and Switch Tasks

##  SYNOPSIS

`ase-tasks`
    [`--help`|`-h`]
    [*id*]

##  DESCRIPTION

The `ase-tasks` skill lists all unfinished tasks. With an *id*, it makes
this task the current one, shows its plan, and names the command which
fits its status. If the agent fleet has stopped at the task with a
question, it shows this question, too.

##  ARGUMENTS

-   *id*:
    The task to switch to.

##  SCENARIOS

-   You want to see what is in progress
-   You want to continue an earlier task

##  EXAMPLES

List the tasks:

```text
❯ /ase-tasks
```

Switch to a task:

```text
❯ /ase-tasks greet-name
```

##  SEE ALSO

[`ase-plan`](../ase-plan/help.md),
[`ase-build`](../ase-build/help.md),
[`ase-fleet`](../ase-fleet/help.md),
[`ase-task-list`](../ase-task-list/help.md),
[`ase-task-view`](../ase-task-view/help.md).

