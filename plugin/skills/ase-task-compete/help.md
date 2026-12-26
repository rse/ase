
##  NAME

`ase-task-compete` - Select the Best Implementation Candidate

##  SYNOPSIS

`ase-task-compete`
    [`--help`|`-h`]
    [`--next`|`-n` *option*[,...]]
    [`--keep`|`-k`]
    [`--worktree`|`-w` *name*]
    [`--source`|`-s` *source*]
    [`--changeset`|`-c` *changeset*]
    [`--stateless`|`-S`]
    [*id*]

##  DESCRIPTION

The `ase-task-compete` skill selects the best of several competing
implementations of a task plan ("best-of-N"). The *candidates* are
created beforehand, optionally by different models, with
`ase-task-implement --candidate` *n* or by
`ase agent implementer start --mode compete`, and are stored as
the attachments `candidate-`*n* of the plan only.

Every candidate is proven via `ase-task-prove`. Only the candidates which
turn out as `PROVEN` are then reviewed, as no other one can win. An
incomplete candidate is not proven at all, and a candidate older than the
plan is ignored with a warning. The candidates are then ranked by:

1.  `PROVEN` before `NOT PROVEN` before `PARTIAL` (incomplete)
2.  fewer `FAILED`, `VACUOUS`, and `BLOCKED` claims
3.  review verdict `APPROVE` before `REJECT`
4.  fewer `HIGH`, and then fewer `MEDIUM` findings
5.  fewer changed lines
6.  lower candidate number

The first candidate wins only if it is both `PROVEN` and `APPROVE`:

-   `SELECTED`: the winner is promoted unchanged into the changeset of
    the plan: *uncommitted* into the (context) worktree for `worktree`,
    committed onto the branch for `branch:`*name*, and stored as the
    attachment for `attachment:`*name*. The checkboxes of the plan are
    ticked, the proof ledger of the winner becomes the proof ledger of the
    plan, and all candidates are removed (unless `--keep` is given).

-   `NONE`: nothing is promoted, and all candidates are kept for a human
    decision.

In both cases, the ranking is recorded as the attachment `selection` of
the plan. On `SELECTED`, the status of the plan becomes `IMPLEMENTED`
(for the `team` and `enterprise` task lifecycle models), resp.
`QUALIFIED` if the plan is in the state `QUALIFYING`.

The plan needs at least one active `REG` or `CON` verification claim, and
a `worktree` changeset needs a working copy without uncommitted changes.
Both are checked before any candidate is proven. If the winner no longer
applies to the changeset, as the source changed meanwhile, the skill
stops with an error and keeps all candidates. If it still applies, it is
promoted with a warning, as it was not proven on the changed source.

The selection usually costs more than the creation of the candidates, as
every candidate is proven by itself, one after another.

##  OPTIONS

-   `--next`|`-n` *option*[,...]:
    Automatically answer the user dialog for the next step. *option*
    is a single token or a *comma-separated chronological list* of
    tokens; the *first* token is consumed by this skill, and any
    remaining tokens are *forwarded* (via `--next`) to the downstream
    skill. Recognized tokens at this skill: `none` (default, interactive
    answer required), `DONE` (stop), `EDIT` (hand off to
    `ase-task-edit`), or `INTEGRATE` (hand off to `ase-task-integrate`,
    or just stop on the verdict `NONE`).

-   `--keep`|`-k`:
    Keep all candidates and their proof ledgers after a winner was
    promoted, instead of removing them. As the promotion changes the plan,
    they are then older than the plan and do not compete again.

-   `--worktree`|`-w` *name*:
    Promote the winner into the *context worktree*
    `.ase/worktree/<name>` instead of the current working copy, as for
    `ase-task-implement`. The option is permitted for a `worktree`
    changeset only.

-   `--source`|`-s` *source*:
    Override the plan's `Source:` key (`worktree` or `branch:`*name*)
    for this run, without changing the plan. It is the start point of a
    newly created context worktree or changeset branch.

-   `--changeset`|`-c` *changeset*:
    Override the plan's `Changeset:` key (`worktree`, `branch:`*name*,
    or `attachment:`*name*) for this run, without changing the plan.

-   `--stateless`|`-S`:
    Ignore the plan's `Status:` key and leave it untouched.

##  ARGUMENTS

-   *id*:
    The unique identifier of the task whose candidates compete. If
    omitted, the *current* task id is used.

##  SCENARIOS

-   You want the best of several implementations of a task plan
-   You want different models to compete on the same task plan
-   You want several implementation candidates proven, reviewed, and ranked

##  EXAMPLES

Create two candidates of the task `hello`, select the better one, and
deliver it:

```text
❯ /ase-task-implement --candidate 1 --next DONE hello
❯ /ase-task-implement --candidate 2 --next DONE hello
❯ /ase-task-compete --next INTEGRATE hello
```

Select the winner, but keep all candidates for a later comparison:

```text
❯ /ase-task-compete --keep hello
```

Promote the winner onto the branch `feature-hello`:

```text
❯ /ase-task-compete --changeset branch:feature-hello hello
```

##  SEE ALSO

[`ase-task-implement`](../ase-task-implement/help.md),
[`ase-task-prove`](../ase-task-prove/help.md),
[`ase-repo-review`](../ase-repo-review/help.md),
[`ase-task-integrate`](../ase-task-integrate/help.md),
[`ase-task-view`](../ase-task-view/help.md).
