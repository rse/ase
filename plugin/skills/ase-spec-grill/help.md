
##  NAME

`ase-spec-grill` - Iteratively Grill a Specification

##  SYNOPSIS

`ase-spec-grill`
    [`--help`|`-h`]
    [`--rounds`|`-r` *n*]
    [`--until`|`-u` `MUST`|`SHOULD`|`MAY`]
    [`--perspective`|`-p` *perspective*]
    [`--ground`|`-G`]
    [`--auto`|`-a`]
    [`--quiet`|`-q`]
    [`--diff`|`-d`]
    [*spec-reference*]

##  DESCRIPTION

The `ase-spec-grill` skill *relentlessly interviews* the user about the
*open points* of the *SpecBook*-based specification (SPEC) and
clarifies them directly in the specification. An open point is a point
at which a later reconciliation of the code to the specification (via
`ase-sync-reconcile -s SPEC -t CODE`) would otherwise have to
*interpret* the specification on its own, because it is silent,
ambiguous, or open there: open ends like "TBD" or open questions,
objects without any description, missing error and edge cases, missing
attributes, types, or value constraints of data, missing inputs and
outputs of interfaces, non-functional requirements without a concrete
threshold, and terms used but nowhere defined. So, `ase-spec-grill`
prepares a reconciliation like `ase-task-grill` prepares an
implementation of a task plan.

The skill complements `ase-spec-lint`: the linting checks the *internal*
consistency and logical coherence of the specification, while the
grilling clarifies whether the specification is *sufficient for an
implementation*. Only *material* open points are raised, and only those
of the focus areas `DOMAIN` (domain-specifics, must be clarified),
`INTERFACE` (externally observable behavior or UI/API interfaces, must
be clarified), and `ARCHITECTURE` (structure, wiring, placement, or
dependencies, should be clarified), as the inner implementation details
are legitimately decided by the reconciliation itself. The existing
code counts as the *current decision*: a point the code already settles
unambiguously and in line with the specification is not raised, while
a point the code settles in conflict with the specification is.

As with `ase-task-grill`, up to 10 questions per round are announced
together below a `GRILLING ROUND K/L` line (plain `GRILLING` for a
single round) as a `QUESTION`/`ANSWERS` table with one row per
question, each row carrying two to three *grounded* answer alternatives
(the one reflecting the current state marked with `⚑`, and the one
critically judged best, if any, marked with `★` as the recommendation,
and a question whose two marked answers differ prefixed with `◉` as
"answer advised"). They are then asked in *one* batch via a single interactive dialog,
whose only answer options are the fixed `AUTO GRILLING` (answer this
and all remaining rounds like `--auto`) and `SKIP GRILLING` (skip the
remaining grilling), plus free-text input, which can cherry-pick
answers with short responses like `1A 2c`. A question not addressed by
the reply accepts its `★` answer, if one exists. Cancelling the dialog
stops the skill, keeping the clarifications of the previous rounds.

After every round, the answers are written into the specification:
existing objects are refined, missing objects are added, and resolved
open ends are removed, while the `Modified:` timestamps of the changed
files are refreshed and the specification is validated via *SpecBook*.
A `SPEC CHANGES` box shows the objects changed by the round (unless
`--quiet` is given). An *unanswered* question leaves the specification
untouched and is simply raised again by a later run, as the grilling
derives the open points afresh from the specification every time.

##  OPTIONS

-   `--rounds`|`-r` *n*:
    The *maximum* number of grill rounds to apply (default: `1`). Each
    round starts from scratch from only the current specification, as
    updated by all previous rounds, and re-derives its questions from
    it. With more than one round, each round is announced as `GRILLING
    ROUND K/L`. The grilling stops early -- announced by a `grilling
    finished early` status line -- once a round finds the open points
    clear enough according to `--until`.

-   `--until`|`-u` `MUST`|`SHOULD`|`MAY`:
    Grill until at least all open points of the given severity or
    higher are clear (default: `MUST`), where the severity follows from
    the focus area: `MUST` (`DOMAIN`, `INTERFACE`) and `SHOULD`
    (`ARCHITECTURE`). As no open point has the severity `MAY`, it acts
    like `SHOULD`. Independent of this, every open point is rated with
    an individual impact (`HIGH`, `MEDIUM`, or `LOW`), which decides
    which points are raised as questions and in which order within a
    focus area.

-   `--perspective`|`-p` *perspective*:
    Grill exclusively from the logical *perspective* -- a keyword or
    short hint like `domain`, `performance`, or `security`. Only open
    points relevant from this perspective are raised as questions. The
    active perspective is shown in the announcement line, like
    `GRILLING (security)`. Without a perspective, the grilling is
    holistic.

-   `--ground`|`-G`:
    Ground the grilling in facts instead of the world knowledge of the
    model alone: once before the first round, the dimensions `WHAT`
    (requirements) and `HOW` (architecture) are grounded in parallel,
    each in the project artifacts (`SPEC` and `DOCS` resp. `CODE` and
    `INFR`) and in iterative Internet/Web searches for the established
    practices, standards, patterns, and pitfalls. These facts serve all
    rounds, both for raising the questions and for deriving their
    answer alternatives. The grounding is shown in the announcement
    line, like `GRILLING (security, grounded)`.

-   `--auto`|`-a`:
    Answer the questions automatically instead of asking the user via
    the interactive dialog: every question gets its `★` recommended
    answer, while a question without a recommendation stays unanswered.
    The questions table is still shown, followed by a status line
    naming the auto-chosen answers, like `auto-chosen answers 1A 3B`.

-   `--quiet`|`-q`:
    Do not print the `SPEC CHANGES` box of the objects changed by a
    round. The status lines and the dialogs stay.

-   `--diff`|`-d`:
    Show how the grilling actually changed the specification: once
    after all rounds, a `SPEC DIFF` box shows the cumulative change of
    all changed specification files as a unified diff, or `(none)` if
    nothing changed. This is especially useful together with `--auto`,
    to review the auto-chosen answers. The diff is always shown in full,
    also together with `--quiet`, and not when the dialog is cancelled.

##  ARGUMENTS

-   *spec-reference*:
    A file, directory, or wildcard reference to the specification files
    to grill. Without it, the *entire* specification is grilled. The
    entire specification always stays the context, and an answer
    requiring a change outside of the referenced files is applied
    nevertheless and reported by a warning.

##  SCENARIOS

-   You want to know whether your specification is sufficient for an implementation
-   You want the open points of your specification clarified before reconciling the code to it
-   You want fuzzy and missing requirements flushed out of your specification
-   You want the decisions an AI would otherwise take on its own to be taken by you

##  EXAMPLES

Grill the entire specification:

```text
❯ /ase-spec-grill
```

Grill a single specification file in up to three rounds:

```text
❯ /ase-spec-grill --rounds 3 docs/spec/data-model.md
```

Grill the specification exclusively from the security perspective,
grounded in the project artifacts and the Internet/Web:

```text
❯ /ase-spec-grill --perspective security --ground
```

Grill the specification with automatically chosen recommended answers
and review the resulting specification changes as a unified diff:

```text
❯ /ase-spec-grill --auto --diff
```

Grill the specification and then reconcile the code to it:

```text
❯ /ase-spec-grill
❯ /ase-sync-reconcile -s SPEC -t CODE
```

##  SEE ALSO

[`ase-spec-edit`](../ase-spec-edit/help.md), [`ase-spec-lint`](../ase-spec-lint/help.md), [`ase-spec-activate`](../ase-spec-activate/help.md),
[`ase-sync-reconcile`](../ase-sync-reconcile/help.md), [`ase-task-grill`](../ase-task-grill/help.md).
