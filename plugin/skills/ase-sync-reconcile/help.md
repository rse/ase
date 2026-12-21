
##  NAME

`ase-sync-reconcile` - Reconcile Artifact Set to Artifact Set

##  SYNOPSIS

`ase-sync-reconcile`
    [`--help`|`-h`]
    [`--bidirectional`|`-b`]
    [`--operation`|`-o` *op*[,...]]
    [`--dry`|`-d`]
    [`--target`|`-t` *target*[,...]]
    [`--source`|`-s` *source*[,...]]
    [`--grill`|`-g`]
    [`--grill-auto`|`-a`]
    [`--grill-rounds`|`-r` *n*]
    [`--grill-until`|`-u` `MUST`|`SHOULD`|`MAY`]
    [`--grill-perspective`|`-p` *perspective*]
    [`--ground`|`-G`]
    [*hint*]

##  DESCRIPTION

The `ase-sync-reconcile` skill reconciles one set of artifact kinds (the
*target*) to *reflect* the *current state* of another set of artifact
kinds (the *source*). It reads the source artifacts and then adjusts the
target artifacts *directly* and *surgically* to match the source state,
while optionally honoring a filtering *hint*.

Both *target* and *source* are comma-separated lists over the six
recognized artifact kinds `SPEC` (Specification, covering both
requirements and architecture), `CODE` (Source Code), `DOCS`
(Documentation), `TASK` (Task Plans), `INFR` (Infrastructure), and
`OTHR` (catch-all). When *source* is `AUTO`, it resolves to all six
kinds *minus* the kinds listed in *target*. Unless `--bidirectional` is
given, a kind present in *target* is never used as its own source.

While reconciling, the skill honors the artifact formats of `SPEC` (the
*SpecBook* models and formats plus the *SpecBook* schema configuration)
and `TASK`; the kinds `CODE`, `DOCS`, `INFR`, and `OTHR` have no
dedicated format contract and are treated as free-form. Changed `SPEC`
artifacts are validated via *SpecBook* linting and the reported
diagnostics are fixed in at most three rounds; any remaining diagnostics
are surfaced.

The changes on the *target* side are the three *operations* `add`
(create content and files the source warrants but the target lacks),
`update` (change existing content the source contradicts), and `remove`
(delete content and files the source no longer supports). The
`--operation` option restricts which of them are applied; whatever an
excluded operation would have changed stays untouched. With `--dry`, no
target artifact is modified at all and the intended changes are shown as
a unified diff instead.

The skill never asks ad-hoc questions. Before updating, it determines the
*open points* of the drift: where the source is silent, ambiguous, or
contradictory on something the target needs, or where the staleness of
target content cannot be decided. Without `--grill`, it resolves them
best-effort on its own by their most conservative resolution (keeping
possibly stale content and adding nothing the source does not support).
With `--grill`, it asks them in regular grilling rounds first, also
under `--dry`. At its end, the skill reports its *own decisions* -- the
best-effort resolutions, including the answers auto-chosen by
`--grill-auto` -- as a `WHAT`/`WHY` table for review, numbered `D01`,
`D02`, etc., and skipped without any own decision.

##  OPTIONS

-   `--bidirectional`|`-b`:
    Reconcile the *target* and *source* artifacts so that they
    faithfully reflect the current state of *each other*, instead of
    only updating the *target* from the *source*. With this flag, a kind
    present in *target* is *not* removed from *source*, and the
    `--operation` restriction applies to both directions.

-   `--operation`|`-o` *op*[,...]:
    The comma-separated list of operations to apply on the target side,
    each one of `add`, `update`, or `remove`. The special value `all`
    (the default) selects all three operations.

-   `--dry`|`-d`:
    Perform the regular reconciliation, but do *not* modify any target
    artifact (neither files nor task plans). Instead, show the intended
    changes as a single unified diff. The SpecBook validation is skipped,
    as nothing is written to disk.

-   `--target`|`-t` *target*[,...]:
    The comma-separated list of artifact kinds to update (default:
    `CODE,DOCS,INFR,OTHR`). An empty target lets the skill error out.

-   `--source`|`-s` *source*[,...]:
    The comma-separated list of artifact kinds to update *from*. The
    special value `AUTO` (the default) resolves to all recognized kinds
    except those in *target*.

-   `--grill`|`-g`:
    Grill the open points of the reconciliation before updating, similar
    to `ase-code-edit --grill`: raise 1-10 questions per round, each
    carrying a focus area (`DOMAIN`, `INTERFACE`, `ARCHITECTURE`, or
    `IMPLEMENTATION`) and a 1-3 word topic hint, listed as a
    `QUESTION`/`ANSWERS` table below a `GRILLING ROUND K/L` line (or
    plain `GRILLING` for a single round). Each row carries two to three
    grounded answer alternatives, with the current resolution marked
    with `⚑` and the recommended one, if any, marked with `★`, and a
    question whose two marked answers differ is prefixed with `◉` as
    "answer advised". The
    questions are then asked in *one* interactive dialog, whose only
    answer options are the fixed `AUTO GRILLING` (answer this and all
    remaining rounds like `--grill-auto`), `SKIP GRILLING` (skip the
    remaining grilling), and `STOP SKILL` (stop the skill) ones, plus
    free-text input, which can cherry-pick answers with short responses
    matching `\d+[a-zA-Z]` (like `1A 2c`). Open points left unanswered
    are resolved best-effort. Without `--grill`, no questions are asked
    at all.

-   `--grill-auto`|`-a`:
    Grill the open points like `--grill` (which it implies), but answer
    the questions automatically instead of asking the user: every
    question gets its `★` recommended answer, while a question without a
    recommendation stays unanswered and is resolved best-effort. The
    questions table is still shown, followed by a status line naming the
    auto-chosen answers, like `auto-chosen answers 1A 3B`.

-   `--grill-rounds`|`-r` *n*:
    The *maximum* number of grill rounds to apply (default: `1`). Each
    round starts from scratch from only the current open points and
    their resolutions. The grilling stops early -- announced by a
    `grilling finished early` status line -- once a round finds the open
    points clear enough according to `--grill-until`. Only effective
    together with `--grill` or `--grill-auto`.

-   `--grill-until`|`-u` `MUST`|`SHOULD`|`MAY`:
    Grill until at least all open points of the given severity or higher
    are clear (default: `MUST`), where the severity follows from the
    focus area: `MUST` (`DOMAIN`, `INTERFACE`), `SHOULD`
    (`ARCHITECTURE`), and `MAY` (`IMPLEMENTATION`). Only effective
    together with `--grill` or `--grill-auto`.

-   `--grill-perspective`|`-p` *perspective*:
    Grill exclusively from the logical *perspective* -- a keyword or
    short hint like `domain`, `performance`, or `security` --, raising
    only open points relevant from this perspective, as shown in the
    announcement line, like `GRILLING (security)`. Only effective
    together with `--grill` or `--grill-auto`.

-   `--ground`|`-G`:
    Ground the reconciliation in facts instead of the world knowledge of
    the model alone: once after reading the artifacts, the dimensions
    `WHAT` (the requirements) and `HOW` (the realization) are grounded in
    parallel. Their artifacts (`SPEC` and `DOCS` for `WHAT`, `CODE` and
    `INFR` for `HOW`) are scanned for the relevant project facts, and the
    Internet/Web is searched iteratively, with at most 5 searches per
    dimension, for the established practices, standards, patterns, and
    pitfalls, focusing especially on special terms and potentially
    outdated aspects. These facts serve the resolution of the open
    points, the grilling (shown like `GRILLING (grounded)`), and the
    updating. If no usable facts are found, a warning is shown and the
    reconciliation falls back to model knowledge.

##  ARGUMENTS

-   *hint*:
    An optional free-form filtering hint that narrows the source and/or
    target artifacts, or the aspects of those artifacts to take into
    account during reconciliation. A file named explicitly by the hint
    is included, even if its artifact kind is not among the target
    resp. source kinds.

##  SCENARIOS

-   You want one artifact set updated to reflect another one
-   You want code and docs aligned with the specification
-   You want the specification recovered from the code base
-   You want spec and code bidirectionally synchronized
-   You want only missing parts added to the documentation, never anything removed
-   You want to preview the reconciliation as a diff before applying it
-   You want to decide the open points of the reconciliation yourself

##  EXAMPLES

Reconcile the code and documentation
to reflect the current specification
in a "forward engineering" approach:

```text
❯ /ase-sync-reconcile -t CODE,DOCS -s SPEC
```

Reconcile the specification from the code and documentation
in a "reverse engineering" approach:

```text
❯ /ase-sync-reconcile -t SPEC -s CODE,DOCS
```

Bidirectionally reconcile specification and code against
each other, limited to the authentication aspect:

```text
❯ /ase-sync-reconcile -b -t SPEC -s CODE authentication
```

Add missing and update outdated parts of the documentation
from the code, but never remove anything:

```text
❯ /ase-sync-reconcile -o add,update -t DOCS -s CODE
```

Preview the reconciliation of the code from the
specification as a unified diff, without applying it:

```text
❯ /ase-sync-reconcile -d -t CODE -s SPEC
```

Reconcile the documentation from the code, grounded in facts,
and decide its open points in a grilling dialog first:

```text
❯ /ase-sync-reconcile -gG -t DOCS -s CODE
```

##  SEE ALSO

[`ase-code-edit`](../ase-code-edit/help.md),
[`ase-spec-grill`](../ase-spec-grill/help.md),
[`ase-repo-changelog`](../ase-repo-changelog/help.md),
[`ase-repo-agents`](../ase-repo-agents/help.md),
[`ase-task-implement`](../ase-task-implement/help.md).
