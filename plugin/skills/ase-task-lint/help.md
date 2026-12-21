
##  NAME

`ase-task-lint` - Lint a Task Plan

##  SYNOPSIS

`ase-task-lint`
    [`--help`|`-h`]
    [`--auto`|`-a`]
    [`--severity`|`-S` `AUTO`|`LOW`|`MEDIUM`|`HIGH`]
    [`--include`|`-i` *aspect*[,...]]
    [`--exclude`|`-e` *aspect*[,...]]
    [`--next`|`-n` *option*[,...]]
    [*id*]

##  DESCRIPTION

The `ase-task-lint` skill lints an existing *task plan* for its
*internal* quality problems, i.e., whether the plan is consistent and
coherent *in itself*. It complements `ase-task-grill`: while grilling
interviews the user about the *open points* of a plan towards a
subsequent `ase-task-implement`, linting judges the plan *strictly
internally* -- it reads neither the code base nor any other artifact
and asks no question about the plan -- and corrects its defects.

The checked aspects, each with its aspect id, are:

```text
T01 FORMAT           T04 REDUNDANCY      T07 FALSIFIABILITY
T02 CLASSIFICATION   T05 TRACEABILITY    T08 METADATA
T03 CONSISTENCY      T06 DECISIVENESS
```

`T01 FORMAT` checks the plan format (frontmatter key order, headings,
and bullet-point syntax). `T02 CLASSIFICATION` checks whether each
bullet-point type fits its content and section (e.g. no realization
detail in a `DOM` bullet-point). `T03 CONSISTENCY` reports contradicting
bullet-points and drifting terminology (one file path, identifier,
option, or concept named differently). `T04 REDUNDANCY` reports restated
facts. `T05 TRACEABILITY` checks that every `DOM` and `IFC`
bullet-point is realized by the `DESIGN (HOW)` section and confirmed by
the `VERIFICATION (WHEN)` section, and that no design bullet-point
serves no requirement. `T06 DECISIVENESS` reports gaps (bullet-points
deciding nothing, like "TBD") and transcripts (spelled-out code bodies).
`T07 FALSIFIABILITY` checks that every `CON` bullet-point is a
falsifiable claim. `T08 METADATA` checks the coherence of the title,
the `Kind`, the `grilled:` tags, and the `After` key with the body.
Cancelled (`[-]`) and deferred (`[>]`) bullet-points are checked for
their format only.

Each finding carries a severity (`HIGH`, `MEDIUM`, `LOW`, or `ACCEPTED`
for a deviation the plan explicitly states as deliberate), cites the
plan lines proving it, and comes with a proposed correction, shown as a
unified diff of the plan (resp. as one line per replaced text for a
project with `grey` or `black` boxing). The user is asked to `ACCEPT` or
`REJECT` it, or to refine it via a free-text hint, which re-proposes the
correction without limit. A correction which *adds* a decision the plan
does not contain yet (like a missing design bullet-point) is a
*best-guess* correction. A finding which the plan alone cannot decide
(like a contradiction without any hint which side is right) is
corrected by marking the involved bullet-points as open questions
(`[?]`), so a subsequent `ase-task-grill` asks the user about them, also
in an already grilled section. Corrections never change the checkboxes
`[/]`, `[x]`, `[-]`, and `[>]`, the `Status` key, or the attachments.

All accepted corrections are saved once at the end. Finally, the user
is offered a hand-off to grilling, editing, implementation, or draft.

##  OPTIONS

-   `--auto`|`-a`:
    Automatically apply every proposed correction without asking the
    user via the interactive dialog, except for the best-guess
    corrections, which are only reported. A closing *LINT RESULT* table
    lists every finding with its outcome (`APPLIED`, `SKIPPED`,
    `FAILED`, or `RESOLVED`, if a previous correction already resolved
    it).

-   `--severity`|`-S` `AUTO`|`LOW`|`MEDIUM`|`HIGH`:
    Set the *severity floor* (default `AUTO`): findings below the chosen
    threshold are silently suppressed, ordered `LOW` < `MEDIUM` <
    `HIGH`. The default `AUTO` means `MEDIUM` for a project with `grey`
    boxing and `LOW` otherwise, while a project with `black` boxing is
    not linted at all. An explicitly given floor always wins over the
    boxing, i.e., it lints a project with `black` boxing, too.
    `ACCEPTED` findings are never suppressed. Surviving findings are
    reported in *descending severity* order.

-   `--include`|`-i` *aspect*[,...]:
    Restrict the checked aspects to the given comma-separated list of
    aspect ids (e.g. `T03,T05`). Without this option, all eight aspects
    are checked.

-   `--exclude`|`-e` *aspect*[,...]:
    Remove the given comma-separated list of aspect ids from the checked
    aspects. Applied *after* `--include`, so `-i T03,T04 -e T04` checks
    `T03` only. An unknown aspect id, or a combination which cancels out
    to an empty set, aborts the skill with an error.

-   `--next`|`-n` *option*[,...]:
    Automatically answer the user dialog for the next step (at the end
    of this skill). *option* is a single token or a *comma-separated
    chronological list* of tokens; the *first* token is consumed by
    this skill and any remaining tokens are *forwarded* (via `--next`)
    to the downstream skill on hand-off. Recognized tokens at this
    skill: `none` (default, interactive answer required), `DONE` (no
    next step), `GRILL` (hand-off to `ase-task-grill`), `EDIT`
    (hand-off to `ase-task-edit`), `IMPLEMENT` (hand-off to
    `ase-task-implement`), or `DRAFT` (hand-off to
    `ase-task-implement --draft`).

##  ARGUMENTS

-   *id*:
    Lint the task with the unique identifier *id* (default: the current task).
    The skill accepts *only* an optional *id* argument and never a
    free-text instruction.

##  SCENARIOS

-   You want a task plan checked for contradictions and drifting terminology
-   You want to know whether every requirement of a plan is realized and confirmed
-   You want gaps, transcripts, and misclassified bullet-points flushed out of a plan
-   You want an accreted plan made coherent again before grilling or implementing it

##  EXAMPLES

Lint the current task plan interactively:

```text
❯ /ase-task-lint
```

Lint the task plan under id `hello` and automatically apply all
non-best-guess corrections:

```text
❯ /ase-task-lint --auto hello
```

Check the current task plan for its consistency and traceability only:

```text
❯ /ase-task-lint -i T03,T05
```

Lint the current task plan, reporting only `HIGH` findings, and then
hand off to grilling:

```text
❯ /ase-task-lint -S HIGH --next GRILL
```

##  SEE ALSO

[`ase-task-grill`](../ase-task-grill/help.md), [`ase-task-edit`](../ase-task-edit/help.md),
[`ase-task-condense`](../ase-task-condense/help.md), [`ase-task-implement`](../ase-task-implement/help.md),
[`ase-task-view`](../ase-task-view/help.md), [`ase-spec-lint`](../ase-spec-lint/help.md).
