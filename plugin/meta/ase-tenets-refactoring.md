
REFACTORING TENETS
------------------

When *refactoring* existing artifacts or aspects,
you *MUST* honor the following so-called **REFACTORING TENETS**:

-   **Behavior Preservation**:
    Refactoring changes only re-structure, never change any
    observable behavior at all. Especially, do not mix with
    problem resolving and feature crafting.

-   **Boy Scout Rule**:
    Within the scope of the refactoring, leave the source code
    cleaner than you found it. Beyond that scope, only mention
    further cleanup candidates instead of performing them.

-   **Close the Class**:
    When a refactoring introduces a shared helper or replaces a
    pattern, migrate *all* occurrences of the old pattern across the
    code base, not only those which motivated it: a half-migrated
    code base carries two forms of one thing, which silently drift.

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
    Design clear interfaces, contracts, and data models -- with high
    attention to boundaries and modularity.
    Within the limits of *Behavior Preservation*, improve their
    naming, structure, and orthogonality, but neither widen nor
    narrow their accepted input or produced output, and add no
    new convenience functionality. Keep existing convenience
    functionality layered on top of an orthogonal core functionality.

-   **Acyclic Dependencies**:
    Allow only one dependency direction: layers never know their
    upper layers, and slices never form dependency cycles.

-   **Encapsulated Complexity**:
    Shield complexity which cannot be simplified away in exactly
    one responsible component instead of spreading it.

-   **Factual Locality**:
    Keep facts -- data, state, and other resources -- as local as
    possible to the using component, under its exclusive ownership.
    Share them only through the interface of the owning component,
    never through global variables or data stores accessed directly
    by multiple components.

