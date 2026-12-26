
##  NAME

`ase-task-implement` - Implement a Task Plan

##  SYNOPSIS

`ase-task-implement`
    [`--help`|`-h`]
    [`--next`|`-n` *option*[,...]]
    [`--worktree`|`-w` *name*]
    [`--source`|`-s` *source*]
    [`--changeset`|`-c` *changeset*]
    [`--draft`|`-d`]
    [`--candidate`|`-C` *n*]
    [`--no-cleanup`|`-K`]
    [`--stateless`|`-S`]
    [`--ground`|`-G`]
    [`--review`|`-r`]
    [`--unsecure`|`-U`]
    [*id*]

##  DESCRIPTION

The `ase-task-implement` skill performs the *final implementation* of
a task plan by creating a complete *change set* from the plan's
*source* (the code basis) into the plan's *changeset* (the location of
the change set). Delivering the change set from there into the plan's
*target* is the separate concern of `ase-task-integrate`. Afterwards
the checkboxes of the realized `DOM`/`IFC`/`ARC`/`IMP` bullet-points
and of the performed and succeeded `REG`/`CON` bullet-points are ticked
to `[x]` (or `[/]` if only partially realized or succeeded), refreshing
the plan's `Modified:` key. Bullet-points in state `[-]` (cancelled) or
`[>]` (deferred) are *skipped*: they are neither realized nor checked,
do not count against completeness, and keep their checkbox untouched.

The *source* is selected by the plan's `Source:` frontmatter key
(if absent, the configured default `project.task.default.source`),
overridable via `--source`:

-   `worktree` (default): the *origin* working copy (the one the skill
    was started in) with its checked-out branch. Without a Git
    repository (or without any commit in it), a `worktree` changeset
    without `--worktree` is implemented directly in the current
    directory. There, `--review` is ignored, and `ase-task-prove` and
    `ase-task-integrate` are not available. All other changesets and
    `--worktree` require a Git repository with at least one commit.
-   `branch:`*name*: the existing branch *name*. For a `worktree`
    changeset without `--worktree`, the origin working copy is
    *switched* to it in place first, but only if it has *no*
    uncommitted changes, otherwise the skill stops and touches nothing.

A context worktree created by `--worktree` carries its *own* branch
*name*, which starts at the source (so the source branch itself is never
checked out there and stays available as the integration target), while
a reused one keeps its own base, so earlier work in it is continued.

The *changeset* is selected by the plan's `Changeset:` frontmatter
key (if absent, the configured default `project.task.default.changeset`),
overridable via `--changeset`:

-   `worktree` (default): the change set stays *uncommitted* in the
    context worktree.
-   `branch:`*name*: the change set is *committed* onto the branch
    *name* -- created from the source if missing -- inside the worktree
    in which this branch is checked out, or inside a newly created
    worktree `.ase/worktree/<name>`, which is removed again after the
    commit (unless `--no-cleanup` is given), while an already existing
    worktree is always kept.
-   `attachment:`*name*: the change set is made and verified in a
    *temporary* worktree, detached at the source commit, and stored as
    the attachment block of type `text/x-diff; charset=utf-8;
    kind="<name>"` (with its base commit in the `Desc:` key) of the
    plan only, leaving all artifacts untouched. An already existing
    attachment of this kind is re-applied first, so re-runs build the
    change set *cumulatively*. A *stale* one -- older than the plan --
    stops the skill with an error, and an already *delivered* one --
    marked `merged` in its `Desc:` key by `ase-task-integrate
    --no-cleanup` -- is not re-applied, but replaced by a fresh change
    set. The `--draft` shorthand selects
    `attachment:draft`, the *implementation draft* of the plan, which
    can be reviewed via `ase-task-view --full` and delivered via
    `ase-task-integrate --draft`. An undelivered draft is *ignored* by
    any other changeset (with a warning), as only `attachment:draft`
    builds upon it.

The `--candidate` *n* shorthand creates one of several *competing*
implementations of the same plan as the attachment
`candidate-`*n*. Every candidate starts afresh from the source,
implements the entire plan, replaces an earlier candidate of the same
number, and leaves the body, checkboxes, and `Status:` key of the plan
untouched. An incomplete one is marked `partial` in its `Desc:` key.
Candidates can also be created for an `IMPLEMENTED` or `DECLINED` plan.
Afterwards, `ase-task-compete` selects the best candidate.

For derived changesets (`branch:` and `attachment:`), *uncommitted*
changes of a `worktree` source are *not* carried over, as they start
at its `HEAD`.

The skill does *not* maintain the *change set snapshot* of the plan
(the attachment block of type `text/x-diff; charset=utf-8;
kind="changeset"`), which only the `implementer` agent of `ase agent`
attaches after its implementation (and `ase-repo-task --changeset` on
deriving a task), but passes an existing one through unchanged.

Unless `--stateless` is given, the plan's `Status:` key follows the
task lifecycle model: for `solo` it stays untouched (as the task is
closed by `ase-task-integrate`), and for `team` and `enterprise` the
plan has to be not yet implemented (`PLANNING` or `STALLED` resp.
`DRAFTED`, `PLANNED`, or `STALLED`, otherwise the implementation is
refused) and it becomes `IMPLEMENTING` before and `IMPLEMENTED` (if
the change set was applied completely and successfully) or `STALLED`
(otherwise) after the implementation.

The *kind of change* stated by the plan's `Kind:` frontmatter key
(`SPECIFYING`, `CRAFTING`, `REFACTORING`, or `RESOLVING`) selects which
*operation-specific tenet set* of the **ASE Tenets** is internalized
before any artifact is touched, in addition to the always applying
**GENERIC TENETS**. If a plan carries no such key, the kind is
*inferred* from the plan content, defaulting to `CRAFTING`.

If the task plan deliberately *omits* the `##  VERIFICATION (WHEN)` section
(as produced by `ase-task-edit` when invoked with `--unverified`),
the entire verification phase is strictly skipped: no build, tests,
linter, type-checker, or program execution is performed once the
source files have been modified.

The implementation runs to *completion*: the skill never concludes
while any point of the plan is still unimplemented, neither because the
change set grew large nor because an open question stands in the way.
Undecided details and defensible alternatives are therefore *decided by
the skill itself*, guided by the surrounding artifacts and the
internalized tenets, instead of interrupting the run with a question.
A point which turns out to be *wrong* -- contradicting the artifacts,
the specification, or another point, or not working as stated -- is
realized by the smallest change which satisfies the intent of the plan,
and is always reported as a *deviation*.

Unless `--unsecure` is given, the skill never *performs* irreversible or
destructive operations, security-sensitive actions, or side effects
outside of its worktree (like dropping a database, rotating keys,
pushing, publishing, or deploying), even if the plan demands them: such
parts stay unrealized and are reported as open points, so the plan
becomes `STALLED` (for `team` and `enterprise`, unless `--stateless` is
given). Changing the artifacts which merely realize such an operation
is still done. A plan so broken that every way to realize it would be a
mere guess is not guessed through either.

Once the change set is applied, the run closes with up to two summaries:
the `OPEN POINTS` box lists everything now waiting for the user --
points left unimplemented on a *genuine blocker* no assumption can
bridge, withheld operations, follow-ups deliberately left out of scope
with their reason, and results needing review -- and a `WHAT`/`WHY`
table lists the *own decisions* of the skill, i.e. those neither made in
the plan nor during grilling, so they can be revisited or overruled.

The table covers the decisions of the focus areas `DOM` (domain), `IFC`
(interface), and `ARC` (architecture), plus every deviation from the
plan (marked `↯`, also of the focus areas `IMP`, `REG`, and `CON`) and
every review finding not fixed under `--review`, ranked in this order
and numbered `D01`, `D02`, etc., each with a brief, keyword-prefixed
decision and rationale. Either summary is omitted entirely when it has
no content.

After implementation, the user is asked whether to stop, hand off to
`ase-task-edit`, hand off to `ase-task-integrate`, or delete the task
plan, unless `--next` pre-selects this choice.

##  OPTIONS

-   `--next`|`-n` *option*[,...]:
    Automatically answer the user dialog for the next step. *option*
    is a single token or a *comma-separated chronological list* of
    tokens; the *first* token is consumed by this skill, and any
    remaining tokens are *forwarded* (via `--next`) to the downstream
    skill. Recognized tokens at this skill: `none` (default,
    interactive answer required), `DONE` (preserve task plan and stop),
    `EDIT` (hand off to `ase-task-edit`), `INTEGRATE` (hand off to
    `ase-task-integrate`, forwarding `--worktree`, `--changeset`,
    `--stateless`, and `--source` as `--target` for a `source` target),
    or `DELETE` (hand off to `ase-task-delete`).

-   `--worktree`|`-w` *name*:
    Operate in the *context worktree* `.ase/worktree/<name>` instead
    of the current working copy: it is *reused* if it already exists,
    otherwise it is *created* with its own branch *name* (checked out if
    it exists, created at the source commit otherwise, so the source
    branch itself is never checked out there). The `worktree` value of the
    changeset refers to it, while the `worktree` value of the source
    (and of the target of a subsequent integration) keeps referring to
    the origin working copy, so an integration delivers the change set
    from the context worktree back into the origin branch. The option
    is permitted for a `worktree` changeset only, as a `branch:` or
    `attachment:` changeset would leave the context worktree unused.

-   `--source`|`-s` *source*:
    Override the plan's `Source:` key (`worktree` or `branch:`*name*)
    for this run, without changing the plan.

-   `--changeset`|`-c` *changeset*:
    Override the plan's `Changeset:` key (`worktree`, `branch:`*name*,
    or `attachment:`*name*) for this run, without changing the plan.

-   `--draft`|`-d`:
    Shorthand for `--changeset attachment:draft`: create the
    *implementation draft* of the plan only, leaving all artifacts
    untouched (a dry-run). Mutually exclusive with `--changeset`.

-   `--candidate`|`-C` *n*:
    Create the *implementation candidate* *n* (`1` to `9`) of the plan
    only, as the attachment `candidate-`*n*, leaving all artifacts and
    the plan body and status untouched. Mutually exclusive with
    `--draft`, `--changeset`, and `--worktree`.

-   `--no-cleanup`|`-K`:
    For a `branch:` changeset, keep the worktree `.ase/worktree/<name>`
    newly created by this run, instead of removing it after the commit,
    so the change set can be reviewed, built, and tested there. Without
    this option, the worktree is removed only if it has no uncommitted
    changes, as the change set lives on the branch alone.

-   `--stateless`|`-S`:
    Leave the plan's `Status:` key untouched.

-   `--ground`|`-G`:
    Ground the implementation in facts instead of the world knowledge
    of the model alone: before any artifact is modified, each dimension
    -- `WHAT` (the requirements), `HOW` (the realization), and `WHEN`
    (the verification, skipped for a plan without verification) -- is
    grounded in parallel. Its artifacts
    (`SPEC` and `DOCS` for `WHAT`, `CODE` and `INFR` for `HOW`, and the
    test and CI files for `WHEN`) are scanned for the project facts
    relevant to the plan, and the Internet/Web is searched iteratively,
    with at most 5 searches per dimension, for the established
    practices, standards, patterns, and pitfalls about it. Both focus
    especially on the special and less known terms and concepts and on
    the aspects which potentially could be outdated in the model
    knowledge, judging every Web fact by its date or version. If no
    usable facts are found, a warning is shown and the implementation
    falls back to model knowledge.

-   `--review`|`-r`:
    Review the implemented change set, before it is stored, by an
    independent reviewer with a fresh context. Its findings are
    re-graded by their actual effect if the change set ships as-is:
    the `HIGH` and `MEDIUM` ones are fixed in a single pass (each fix of
    a behavioral defect proven by a test which fails before and passes
    after it, unless the plan omits its verification), the `LOW` ones
    are reported as deferred minors in the `OPEN POINTS` box, and the
    declined or not fixed ones as own decisions. There is no second
    review.

-   `--unsecure`|`-U`:
    Permit the irreversible, destructive, security-sensitive, and
    outside side-effecting operations demanded by the plan, which are
    otherwise withheld and reported as open points.

##  ARGUMENTS

-   *id*:
    The unique identifier of the task whose plan should be
    implemented. If omitted, the *current* task id is used.

##  SCENARIOS

-   You want a task plan turned into actual changes
-   You want the planned change set applied and verified
-   You want the change set committed onto a dedicated branch
-   You want the change set attached to the plan for review only
-   You want a dry-run of the implementation as a reviewable draft
-   You want multiple competing implementations to pick the best one from
-   You want the implementation isolated in a Git worktree
-   You want the change set reviewed and fixed before it is stored

##  EXAMPLES

Implement the current task plan in the current working copy:

```text
❯ /ase-task-implement
```

Implement a specific task and delete the plan when done:

```text
❯ /ase-task-implement --next DELETE hello
```

Draft the implementation of the task `hello` and apply the draft when
done:

```text
❯ /ase-task-implement --draft --next INTEGRATE hello
```

Create two competing implementation candidates of the task `hello` and
select the best one:

```text
❯ /ase-task-implement --candidate 1 --next DONE hello
❯ /ase-task-implement --candidate 2 --next DONE hello
❯ /ase-task-compete hello
```

Implement the task `hello` inside the isolated Git worktree
`.ase/worktree/hello` and integrate it afterwards:

```text
❯ /ase-task-implement --worktree hello --next INTEGRATE,DONE hello
```

Implement the task `hello` by committing its change set onto the
branch `feature-hello`:

```text
❯ /ase-task-implement --changeset branch:feature-hello hello
```

Implement the current task plan and let its change set be reviewed and
fixed by a fresh reviewer before it is stored:

```text
❯ /ase-task-implement --review
```

##  SEE ALSO

[`ase-task-edit`](../ase-task-edit/help.md), [`ase-task-integrate`](../ase-task-integrate/help.md),
[`ase-task-view`](../ase-task-view/help.md), [`ase-task-delete`](../ase-task-delete/help.md),
[`ase-task-prove`](../ase-task-prove/help.md), [`ase-task-compete`](../ase-task-compete/help.md).

