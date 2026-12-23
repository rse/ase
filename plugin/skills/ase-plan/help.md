
##  NAME

`ase-plan` - Plan a Change

##  SYNOPSIS

`ase-plan`
    [`--help`|`-h`]
    [`--no-grill`|`-G`]
    [`--fleet`|`-f`]
    [*id* | *id*`:` *what* | *what*]

##  DESCRIPTION

The `ase-plan` skill is the first of the *core commands*, the small set
of commands for the everyday work with ASE: `ase-plan`, `ase-build`,
`ase-check`, and `ase-ship`, accompanied by `ase-fix`, `ase-explain`,
`ase-tasks`, `ase-spec`, and `ase-ask`. Each one ends by naming the
command to run next.

It turns a description into a named and stored *task plan*, and then
*grills* you: it asks the questions the plan leaves open, each with a
recommended answer, and writes your answers into the plan. No project
file is changed.

Without an *id*, a new task is created. If the current task has a plan
which is not built yet, you are asked whether to refine it instead.

With the *id* of an existing task, its plan is refined, and the task is
re-opened if necessary. A finished task stays as it is: a new task like
*id*`-2` is planned instead, so there is always something to build.

With `--fleet`, the plan is additionally checked for contradictions,
gets its own Git branch as the place of its change set, and is moved
into the status `PLANNED`, in which the implementer of a running agent
fleet claims it. A plan with open questions is not released. This
requires the task lifecycle `enterprise`.

##  OPTIONS

-   `--no-grill`|`-G`:
    Skip the questions, for small and clear changes.

-   `--fleet`|`-f`:
    Release the plan to the agent fleet, instead of building it yourself.

##  ARGUMENTS

-   *id*:
    The task to plan. If omitted, a new id is derived from *what*.

-   *what*:
    The change to plan, or the refinement of an existing plan.

##  SCENARIOS

-   You want to agree on a change before any code is written
-   You want a change to be built by the agent fleet
-   You want to refine an existing plan

##  EXAMPLES

Plan a change and answer the open questions:

```text
❯ /ase-plan add a --name option to the greeting
```

Plan a small change without questions:

```text
❯ /ase-plan --no-grill print the version on --version
```

Refine the plan of a task:

```text
❯ /ase-plan greet-name: reject an empty name
```

Plan a change for the agent fleet:

```text
❯ /ase-plan --fleet add a --shout option
```

##  SEE ALSO

[`ase-build`](../ase-build/help.md),
[`ase-tasks`](../ase-tasks/help.md),
[`ase-task-edit`](../ase-task-edit/help.md),
[`ase-task-grill`](../ase-task-grill/help.md),
[`ase-task-lint`](../ase-task-lint/help.md).

