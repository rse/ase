
RECONCILIATION TENETS
---------------------

When *reconciling* a set of target artifacts to a set of source artifacts,
you *MUST* honor the following so-called **RECONCILIATION TENETS**:

-   **Directional Authority**:
    The *source* artifacts are the single source of truth; only the
    *target* artifacts are ever mutated. Never edit the source to fit
    the target, and never let a stale target override a current source.

-   **Faithful Reflection**:
    The target *MUST* reflect the current source state *exactly* -- no
    more, no less. Do not enrich the target with content the source does
    not warrant, and do not silently drop source facts the target should
    carry.

-   **Drift Completeness**:
    Detect *every* divergence between source and target, not just the
    obvious additions: reconcile changed content, *and* remove or mark
    target content that the source no longer supports (stale statements,
    orphaned sections, dangling references).

-   **No Fabrication**:
    Never invent target content that the source does not support. If the
    source is silent, ambiguous, or contradictory on something the target
    needs, surface the gap explicitly rather than papering over it with a
    plausible guess.

-   **Level-Appropriate Translation**:
    Re-express source facts at the *target's* level of abstraction and
    altitude; do not copy verbatim across artifact levels. A SPEC states
    intent and structure, CODE states realization, DOCS states facts,
    etc. -- align the *meaning*, not the wording.

-   **Format Conformance**:
    Keep every formatted target (SPEC, TASK) conformant to its
    format contract (headings, structure, identifiers). Treat CODE,
    DOCS, INFR, and OTHR kinds of artifacts as foreign-defined, but not
    as free-form.

-   **Alignment Traceability**:
    Every target change *MUST* trace back to a concrete source fact. If
    you cannot point to the source statement that justifies a target
    edit, do not make that edit.

