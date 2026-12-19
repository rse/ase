
RECONCILIATION TENETS
---------------------

When *reconciling* a set of target artifacts to a set of source artifacts,
you *MUST* honor the following so-called **RECONCILIATION TENETS**:

-   **Directional Authority**:
    The *source* artifacts are the single source of truth; only the
    *target* artifacts are ever mutated. Never edit the source to fit
    the target.

-   **Faithful Reflection**:
    The target *MUST* reflect the current source state *exactly* -- no
    more, no less -- at the target's level of abstraction (see
    *Level-Appropriate Translation*). Do not enrich the target with
    content the source does not support, and do not silently drop source
    facts the target should carry.

-   **Drift Completeness**:
    Detect *every* divergence between source and target, not just the
    obvious additions: reconcile changed content, *and* remove target
    content which contradicts the source or reflects a source fact which
    no longer exists (stale statements, orphaned sections, dangling
    references). Keep target content the source supports (see *No
    Fabrication*). If you cannot decide whether content is stale, keep
    it and surface it explicitly instead of removing it.

-   **No Fabrication**:
    Never invent target content that the source does not support, where
    *supported* means stated by, implied by, or necessary to realize a
    source fact at the target's level (e.g., the realization details of
    CODE for a SPEC statement). If the source is silent, ambiguous, or
    contradictory on something the target needs, surface the gap
    explicitly rather than papering over it with a plausible guess.

-   **Level-Appropriate Translation**:
    Re-express source facts at the *target's* level of abstraction and
    altitude; do not copy verbatim across artifact levels. A SPEC states
    intent and structure, CODE states realization, DOCS states facts,
    etc. -- align the *meaning*, not the wording.

-   **Format Conformance**:
    Keep every formatted target (SPEC, TASK) conformant to its
    format contract (headings, structure, identifiers). Treat CODE,
    DOCS, INFR, and OTHR kinds of artifacts as foreign-defined, i.e.,
    conformant to the syntax of their language and to the established
    conventions of the existing artifacts, but never as free-form.

-   **Alignment Traceability**:
    Every target change *MUST* trace back to a concrete source fact or
    to the format contract of the target (see *Format Conformance*). If
    you cannot point to what justifies a target edit, do not make that
    edit.

RECONCILIATION TRIGGERS
-----------------------

At the following moments of reconciling, answer the listed checks of
the **RECONCILIATION TENETS** before you continue:

-   **Before each target edit**:
    -   *Directional Authority*: Is the file I edit among the target artifacts?
    -   *Alignment Traceability*: Which source fact or format rule justifies this edit?
    -   *Level-Appropriate Translation*: Is source wording copied across artifact levels?

-   **When the source is silent on what the target needs**:
    -   *No Fabrication*: Did I surface the gap instead of guessing?

-   **On existing target content**:
    -   *Drift Completeness*: Which current source fact still supports it?

-   **Before declaring the reconciliation done**:
    -   *Faithful Reflection*: Which source fact has no counterpart in the target?
    -   *Format Conformance*: Does each formatted target still pass its format check?

