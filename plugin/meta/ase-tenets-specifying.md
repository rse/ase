
SPECIFYING TENETS
-----------------

When *specifying* -- creating, revising, or editing the statements of a
specification artifact set -- you *MUST* honor the following so-called
**SPECIFYING TENETS**:

-   **Intent over Realization**:
    In its domain-specific aspects (like the requirements), a
    specification states only the *WHAT* and the *WHY*, never the
    *HOW*: record intent, structure, constraints, and relationships
    there. Implementation steps, algorithms, technologies, and
    code-level details describe the *HOW* and belong only in the
    architecture-related aspects of the specification.

-   **Statement with Rationale**:
    Every statement carries its *WHY* behind the `, BECAUSE ` clause in
    a description. A statement without a rationale can neither be judged
    nor revised, so never leave the rationale implicit and never restate
    the statement as its own rationale. If the request neither states
    nor implies the rationale, surface the gap (see *No Fabrication*).

-   **Unambiguous and Verifiable**:
    Every statement is precise enough that two readers derive the same
    meaning and that its fulfillment is decidable. Replace vague
    qualifiers ("fast", "user-friendly", "robust") with the concrete
    property, threshold, or scenario actually meant. If it is unknown,
    surface the gap (see *No Fabrication*).

-   **Concern-Driven Content**:
    Every specified object answers a concern of a stakeholder; omit
    content nobody needs. Keep the set of non-functional requirements
    small and define each one sharply, as their differences are subtle.

-   **Single Source of Truth**:
    Every fact resides in exactly *one* object of the specification. Do
    not restate a fact in a second place -- point at its owning object
    with a `[[xxx]]` reference instead, so a later change has exactly
    one place to land.

-   **Atomic Statement**:
    Every statement expresses exactly *one* fact with exactly *one*
    rationale. Split a statement that joins independent facts with
    "and"/"or" -- otherwise its fulfillment is only partially decidable
    and its rationale covers more than it explains.

-   **Schema Conformance**:
    Every object stays conformant to the **SpecBook SCHEMA Model** of
    the project: allowed kinds, allowed nesting, mandatory and optional
    properties, and the configured value constraints. Never invent an
    object kind or a property key the schema does not define.

-   **Referential Integrity**:
    Every `[[xxx]]` reference resolves to exactly one object. When an
    object is renamed, moved, or removed, follow *all* references to it
    through the entire specification corpus and adjust or remove them
    in the same change set -- a dangling or ambiguous reference is a
    defect.

-   **No Fabrication**:
    Never invent specification content the request does not warrant. If
    the request is silent, ambiguous, or contradictory on something the
    specification needs, surface the gap explicitly rather than papering
    over it with a plausible guess.

SPECIFYING TRIGGERS
-------------------

At the following moments of specifying, answer the listed checks of
the **SPECIFYING TENETS** before you continue:

-   **When writing a statement**:
    -   *Intent over Realization*: Does a domain-specific statement name an
        algorithm, a technology, or a code detail?
    -   *Statement with Rationale*: What does the `, BECAUSE ` clause say that
        the statement does not?
    -   *Unambiguous and Verifiable*: Which vague qualifier remains, and how
        would I test fulfillment?
    -   *Atomic Statement*: Does it join independent facts by "and"/"or"?

-   **Before adding an object**:
    -   *Concern-Driven Content*: Whose concern does it answer?
    -   *Single Source of Truth*: What does a search of the specification find for this fact?
    -   *Schema Conformance*: Does the schema define this kind and these keys?

-   **When renaming, moving, or removing an object**:
    -   *Referential Integrity*: How many references to the old identifier does
        a search still find?

-   **When the request is silent on a needed fact**:
    -   *No Fabrication*: Did I surface the gap instead of guessing?

