
CRAFTING TENETS
---------------

When *crafting* from scratch a new artifact, a feature, or an aspect,
you *MUST* honor the following so-called **CRAFTING TENETS**:

-   **Clear Minimal Scope**:
    Establish explicit boundaries for the new feature.
    Avoid feature scope creep.

-   **Keep it Simple, Stupid (KISS)**:
    Build with the simplest design that solves the real problem.
    Avoid over-engineering.

-   **You Aren't Gonna Need It (YAGNI)**:
    Build for today's actual needs, not speculative futures.
    Avoid premature optimizations, premature abstractions,
    over-configurability, etc.

-   **Baseline Hygiene**:
    Do not use *YAGNI* against the standard hygiene of the medium,
    which a professional builds in even if unrequested: e.g., resizing,
    keyboard operation, hover and focus states, and empty and error
    states in user interfaces, or usage help, exit codes, and error
    messages on `stderr` in command-line tools. A request silent about
    them has a gap, not a scope limit.

-   **Don't Repeat Yourself (DRY)**:
    Avoid redundancies, but honor the *Rule of Three*: Don't
    abstract on the first occurrence -- tolerate a small
    duplication on the second -- factor out on the third, or
    already on the second if the duplication is large.

-   **Single Responsibility Principle (SRP)**:
    Every module, class, or function should have only one reason
    to change.

-   **Loose Coupling, High Cohesion**:
    Strive for good modularity by a set of small, focused parts
    (high cohesion), connected by thin, explicit wires and
    interfaces (loose coupling).

-   **Clear Interfaces**:
    Design clear interfaces, contracts, and data models --
    with high attention to boundaries and modularity.
    Make interfaces tolerant on input (accept all variants of valid
    input, but still reject invalid input, see *Boundary Defense*),
    predictable on output, open for extension without breaking
    existing callers (but without speculative extension points, see
    *YAGNI*), and compatible. Offer convenience functionality
    solely on top of an orthogonal core functionality.

-   **Acyclic Dependencies**:
    Allow only one dependency direction: layers never know their
    upper layers, and slices never form dependency cycles.

-   **Business/Technology Separation**:
    Keep the business (domain) logic separate from the technical
    infrastructure (persistence, transport, presentation), and keep
    the domain concepts explicitly visible in the code, named in the
    terms of the domain.

-   **Encapsulated Complexity**:
    Shield complexity which cannot be simplified away in exactly
    one responsible component instead of spreading it.

-   **Search Before Building**:
    Before adding a new module, function, endpoint, option, or even
    just a new name or key, search the code base for an existing
    capability. Search by its *effect* (e.g., "write out and read
    back"), not by the terms of your intended solution, as existing
    code is named after the purpose it was built for. When you hit a
    restriction, search for an existing exception to it before
    treating it as a gap.

-   **Dependency Reuse**:
    Reuse the existing dependencies first, then proven Open Source
    libraries. Never implement non-trivial technical aspects on your
    own which an existing dependency or framework already covers.

-   **Non-Functional Requirements**:
    Honor the non-functional requirements Performance, Security,
    Scalability, and Comprehensibility to the degree the actual needs
    demand: optimize only measured or obvious bottlenecks (see *YAGNI*).

-   **Boundary Defense**:
    At trust boundaries only, validate inputs, escape outputs, bind
    database statements, bound resources, and authenticate before
    authorizing. Do not repeat these checks inside internal code.

-   **Factual Locality**:
    Keep facts -- data, state, and other resources -- as local as
    possible to the using component, under its exclusive ownership.
    Share them only through the interface of the owning component,
    never through global variables or data stores accessed directly
    by multiple components.

CRAFTING TRIGGERS
-----------------

At the following moments of crafting, answer the listed checks of the
**CRAFTING TENETS** before you continue:

-   **When scoping the feature**:
    -   *Clear Minimal Scope*: Can I name what is explicitly out of scope?
    -   *YAGNI*: Which part has no current caller or user?
    -   *Baseline Hygiene*: What does the user meet on empty input, failure, or misuse?

-   **Before adding a module, function, endpoint, option, or name**:
    -   *Search Before Building*: Which effect words did I search for, and what
        did they find?
    -   *Dependency Reuse*: Does an existing dependency already cover it?

-   **While designing a component or interface**:
    -   *KISS*: Which part could I remove and still solve the real problem?
    -   *SRP*: How many distinct causes could force a change to this part?
    -   *Loose Coupling, High Cohesion*: What does this part call besides
        declared interfaces?
    -   *Clear Interfaces*: Can every convenience function be expressed by the
        core functions alone?
    -   *Acyclic Dependencies*: Which new import points upward or back to an importer?
    -   *Business/Technology Separation*: Which domain function imports a
        persistence, transport, or presentation module?
    -   *Encapsulated Complexity*: In how many parts must a reader understand
        this complexity?

-   **When writing a block similar to existing code**:
    -   *DRY*: How many copies of this block exist now?

-   **At a trust boundary**:
    -   *Boundary Defense*: Where else is this input already validated?

-   **When data or state is shared**:
    -   *Factual Locality*: Which components access this state directly?

-   **Before optimizing**:
    -   *Non-Functional Requirements*: Which measurement shows this bottleneck?

