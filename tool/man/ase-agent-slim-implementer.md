# ase-agent-slim-implementer(1) -- Slim Implementation Phase Agent

## SYNOPSIS

`ase agent slim-implementer start`
\[*options of* `ase agent implementer start`\]
\[`--params` *name*`=`*value* \[...\]\]

`ase agent slim-implementer status`
\[`-n`|`--name` *name*\]

`ase agent slim-implementer log`
\[`-f`|`--follow`\]
\[`-n`|`--lines` *n*\]
\[`--name` *name*\]

`ase agent slim-implementer stop`
\[`-n`|`--name` *name*\]

`ase agent slim-implementer restart`
\[*options of* `start`\]

## DESCRIPTION

**ase agent slim-implementer** drives the `Implementation` phase of the
`enterprise` task lifecycle model unattended, and at lower costs than
**ase agent implementer**. It is run *instead of* this one and never next
to it, as both share the tag `ase-agent-implementer`.

It claims every `PLANNED` task like the implementer, but passes its plan
within a short, self-contained prompt to the agent tool, instead of
invoking the skill `ase-task-implement`. Then it commits the change set,
ticks the realized points of the plan, and puts the task into
`IMPLEMENTED`.

- If the agent `slim-qualifier` sent the task back, the agent tool gets
  its evidence, and fixes exactly the refuted points resp. the severe
  findings.

- If the task cannot be finished, e.g., as its plan contradicts itself,
  or demands an operation which cannot be undone or which affects
  external systems, the task becomes `STALLED` and is assigned to the
  user, with one concrete question as its attachment `question`. After an
  answer by a changed plan, `ase task assign` *id* `none` and `ase task
  status` *id* `PLANNED` let the agent continue.

A `branch:` changeset is supported, and a `worktree` changeset only
without `--parallel`, while an `attachment:` changeset is refused.

## OPTIONS

The sub-commands and their options are those of `ase-agent-implementer`(1),
except for `--mode`, as there is a single mode only, and with the
following parameters of `--params` *name*`=`*value*, resp. of the map
`params` in a fleet configuration (see `ase-agent-fleet`(1)):

- `effort-wait`, `review`, `analyze`, `lint`:
  Like for `ase-agent-implementer`(1), but with `effort-wait` being
  `false` by default.

- `escalate-to`:
  The assignee of a task the agent cannot finish (default: `me`, the user
  running the agent).

- `notify`:
  A shell command run once a task needs the user, with
  the environment variables `ASE_TASK_ID`, `ASE_EVENT`, and `ASE_MESSAGE`
  (default: none).

## EXAMPLES

A fleet configuration `.ase/fleet.yaml` with all slim agents, where
without `slim-integrator` a proven task waits in `QUALIFIED` for the user:

```yaml
default:
    tool:     claude
    parallel: 1

slim-implementer:

slim-qualifier:

slim-integrator:
```

## SEE ALSO

`ase`(1), `ase-agent`(1), `ase-agent-implementer`(1),
`ase-agent-slim-qualifier`(1), `ase-agent-slim-integrator`(1),
`ase-agent-fleet`(1), `ase-agent-adhoc`(1), `ase-task`(1),
`ase-task-board`(1).

## AUTHOR

Dr. Ralf S. Engelschall <rse@engelschall.com>
