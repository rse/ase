# ase-agent-slim-qualifier(1) -- Slim Qualification Phase Agent

## SYNOPSIS

`ase agent slim-qualifier start`
\[*options of* `ase agent qualifier start`\]
\[`--params` *name*`=`*value* \[...\]\]

`ase agent slim-qualifier status`
\[`-n`|`--name` *name*\]

`ase agent slim-qualifier log`
\[`-f`|`--follow`\]
\[`-n`|`--lines` *n*\]
\[`--name` *name*\]

`ase agent slim-qualifier stop`
\[`-n`|`--name` *name*\]

`ase agent slim-qualifier restart`
\[*options of* `start`\]

## DESCRIPTION

**ase agent slim-qualifier** drives the `Qualification` phase of the
`enterprise` task lifecycle model unattended. It is run *instead of*
**ase agent qualifier** and never next to it, as both share the tag
`ase-agent-qualifier`.

It claims every `IMPLEMENTED` task like the qualifier, but *proves* it in
a fresh session of the agent tool: it executes every `CON`, `REG`, and
`TST` claim of the plan and the tests of the project, and stores the
evidence as the attachment `proof` of the task. A proof without evidence
for every claim is never accepted. A failure only on absurd input the plan
does not mention, like a number with thousands of digits, does not refute
the task.

- A proven task is put into `QUALIFIED`.

- A refuted task is put back into `PLANNED`, where the agent
  `slim-implementer` fixes it by the evidence.

- A task still refuted after all retries, or one only the user can decide
  on, becomes `DECLINED` and is assigned to the user, with one concrete
  question as its attachment `question`.

Optionally (see the parameter `review`), a proven task is afterwards
*reviewed* in another fresh session for severe defects its plan does not
mention, like crashes, data loss, security holes, or broken earlier
behavior. Meanwhile it waits in `IMPLEMENTED` with the tag
`ase-agent-qualifier-review:pending`, so it is never integrated without
its review. The findings are stored as the attachment `review`. A severe
one sends the task back like a refuted proof, while the minor ones are
only reported.

## OPTIONS

The sub-commands and their options are those of `ase-agent-qualifier`(1),
except for `--mode`, as there is a single mode only, and with the
following parameters of `--params` *name*`=`*value*, resp. of the map
`params` in a fleet configuration (see `ase-agent-fleet`(1)):

- `retries`:
  How often a task is sent back to the implementer by its proof or its
  review, before the user is asked, from `0` to `5` (default: `2`). A
  `worktree` changeset is never sent back.

- `review`:
  Which proven tasks are reviewed: `tagged` for those with the tag
  `fleet-review` (default), `always`, or `never`.

- `escalate-to`:
  The assignee of a task the agent cannot finish (default: `me`, the user
  running the agent).

- `notify`:
  A shell command run once a task needs the user, or is proven, with
  the environment variables `ASE_TASK_ID`, `ASE_EVENT`, and `ASE_MESSAGE`
  (default: none).

## EXAMPLES

Review every proven task of a fleet, by its configuration
`.ase/fleet.yaml`:

```yaml
slim-implementer:

slim-qualifier:
    params:
        review: always
```

Request the review of a single task, by a key of its frontmatter:

```yaml
Tags:      fleet-review
```

## SEE ALSO

`ase`(1), `ase-agent`(1), `ase-agent-qualifier`(1),
`ase-agent-slim-implementer`(1), `ase-agent-slim-integrator`(1),
`ase-agent-fleet`(1), `ase-agent-adhoc`(1), `ase-task`(1),
`ase-task-board`(1).

## AUTHOR

Dr. Ralf S. Engelschall <rse@engelschall.com>
