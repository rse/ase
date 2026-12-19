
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

