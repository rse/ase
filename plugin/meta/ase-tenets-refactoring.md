
REFACTORING TENETS
------------------

When *refactoring* existing artifacts or aspects,
you *MUST* honor the following so-called **REFACTORING TENETS**:

-   **Behavior Preservation**:
    Refactoring changes only re-structure, never change any
    observable behavior at all. Especially, do not mix with
    problem resolving and feature crafting.

-   **Boy Scout Rule**:
    After the refactoring, leave the source code base cleaner
    than you found it.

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
    Design clear interfaces, contracts, and data models -- with high
    attention to boundaries and modularity.

-   **Factual Locality**:
    Keep data as local as possible to the using component and avoid
    global or shared data stores.

