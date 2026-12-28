
##  NAME

`ase-fleet` - Hand a Plan to the Agent Fleet

##  SYNOPSIS

`ase-fleet`
    [`--help`|`-h`]
    [`--review`|`-r`]
    [*id*]

##  DESCRIPTION

The `ase-fleet` skill is the counterpart of `ase-build`: it hands the plan
of the current or given task over to the *agent fleet*, which builds it
unattended in the background, instead of building it in your session.

The plan is checked for contradictions, gets its own Git branch as the
place of its change set, and is moved into the status `PLANNED`, in which
the implementer of a running agent fleet claims it. A plan with open
questions is not released, as no agent can ask back. How far the fleet
takes the task depends on the agents it runs.

The fleet itself is not started. This is done once in a terminal with
`ase agent fleet start`. It requires the task lifecycle `enterprise`.

A task the fleet has handed back to you with a question is released the
same way: answer the question by refining the plan with `ase-plan`, and
run `ase-fleet` again. It is then no longer assigned to you.

##  OPTIONS

-   `--review`|`-r`:
    Let the agent fleet review the change set for severe defects like
    crashes, data loss, or security holes, once the plan is proven. For
    risky changes, as it costs extra. It applies to a fleet with the
    agent `slim-qualifier`, while the agent `qualifier` reviews every
    change set anyway. Without this option, an earlier request for a
    review is withdrawn.

##  ARGUMENTS

-   *id*:
    The task to hand over. If omitted, the current task is used.

##  SCENARIOS

-   You have a plan and want it built in the background
-   You want to hand over several plans at once
-   You have answered a question of the fleet

##  EXAMPLES

Hand over the current task:

```text
❯ /ase-fleet
```

Hand over a risky task, to be reviewed after its proof:

```text
❯ /ase-fleet --review encrypt-tokens
```

Answer a question of the fleet:

```text
❯ /ase-plan ranking: players with equal scores share a rank
❯ /ase-fleet ranking
```

##  SEE ALSO

[`ase-plan`](../ase-plan/help.md),
[`ase-build`](../ase-build/help.md),
[`ase-tasks`](../ase-tasks/help.md),
[`ase-task-lint`](../ase-task-lint/help.md).

