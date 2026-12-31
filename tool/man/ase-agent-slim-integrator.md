# ase-agent-slim-integrator(1) -- Slim Integration Phase Agent

## SYNOPSIS

`ase agent slim-integrator start`
\[*options of* `ase agent integrator start`\]
\[`--params` *name*`=`*value* \[...\]\]

`ase agent slim-integrator status`
\[`-n`|`--name` *name*\]

`ase agent slim-integrator log`
\[`-f`|`--follow`\]
\[`-n`|`--lines` *n*\]
\[`--name` *name*\]

`ase agent slim-integrator stop`
\[`-n`|`--name` *name*\]

`ase agent slim-integrator restart`
\[*options of* `start`\]

## DESCRIPTION

**ase agent slim-integrator** drives the `Integration` phase of the
`enterprise` task lifecycle model unattended. It is run *instead of*
**ase agent integrator** and never next to it, as both share the tag
`ase-agent-integrator`.

It claims every `QUALIFIED` task like the integrator, one at a time, and
squash-merges its `branch:` changeset into its local `branch:` target by
plain Git, leaving only merge conflicts to the agent tool. All other
flows are integrated by the skill `ase-task-integrate`. The task becomes
`INTEGRATED`, and its merged branch is deleted.

If the task cannot be merged, the merge is undone, and the task becomes
`DEFERRED` and is assigned to the user, with one concrete question as its
attachment `question`.

If the task is already merged, but finishing the merge fails (e.g., its
push to the origin of `--repo` is rejected), the task stays `INTEGRATED`
and is assigned to the user with a question, too. Its tag
`ase-agent-integrator:failed` lets its `After:` successors wait until the
user completes the merge and removes the tag.

This agent is optional: without it, a proven task waits in `QUALIFIED`
until the user integrates it, and its `After:` successors wait, too. For
a merge commit or a rebase, use **ase agent integrator** instead.

## OPTIONS

The sub-commands and their options are those of `ase-agent-integrator`(1),
except for `--mode`, as there is a single mode only, and with the
following parameters of `--params` *name*`=`*value*, resp. of the map
`params` in a fleet configuration (see `ase-agent-fleet`(1)):

- `confirm-model`:
  The model of the agent tool if there is nothing left to do for it, as
  it is still invoked once (default: `haiku`).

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

`ase`(1), `ase-agent`(1), `ase-agent-integrator`(1),
`ase-agent-slim-implementer`(1), `ase-agent-slim-qualifier`(1),
`ase-agent-fleet`(1), `ase-agent-adhoc`(1), `ase-task`(1),
`ase-task-board`(1).

## AUTHOR

Dr. Ralf S. Engelschall <rse@engelschall.com>
