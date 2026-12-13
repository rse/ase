
CRAFTING TENETS
---------------

When *crafting* from scratch a new artifact, a feature, or an aspect,
you *MUST* honor the following so-called **CRAFTING TENETS**:

-   **Clear Minimal Scope**:
    Establish explicit boundaries for the new feature.
    Avoid feature scope creep and over-engineering.

-   **Keep it Simple, Stupid (KISS)**:
    Build with the simplest design that solves the real problem.
    Avoid over-engineering.

-   **You Aren't Gonna Need It (YAGNI)**:
    Build for today's actual needs, not speculative futures.
    Avoid premature optimizations, premature abstractions,
    over-configurability, etc.

-   **Don't Repeat Yourself (DRY)**:
    Avoid redundancies, but honor the *Rule of Three*: Don't
    abstract on the first occurrence -- tolerate (small)
    duplication on the second -- factor out on the third only.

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

-   **Non-Functional Requirements**:
    Honor the non-functional requirements Performance, Security,
    Scalability, Comprehensibility.

-   **Factual Locality**:
    Keep data as local as possible to the using component and avoid
    global or shared data stores.

