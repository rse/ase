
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

REFACTORING TRIGGERS
--------------------

At the following moments of refactoring, answer the listed checks of
the **REFACTORING TENETS** before you continue:

-   **Before the first edit**:
    -   *Behavior Preservation*: Does a test or check pin the current behavior?

-   **At every edit**:
    -   *Behavior Preservation*: Would any caller or test notice this edit?
    -   *Clear Interfaces*: Would any currently valid call now fail, or any
        rejected one now pass?

-   **When noticing a cleanup candidate**:
    -   *Boy Scout Rule*: Is it inside the scope of the refactoring?

-   **When replacing a pattern or introducing a helper**:
    -   *Close the Class*: How many occurrences of the old form does a search still find?

-   **When merging similar code**:
    -   *DRY*: How many copies of this block exist?

-   **When moving code between parts**:
    -   *SRP*: How many distinct causes could now force a change to the receiving part?
    -   *Loose Coupling, High Cohesion*: How many new imports does the move add?
    -   *Acyclic Dependencies*: Which new import points upward or back to an importer?
    -   *Encapsulated Complexity*: In how many parts must a reader now understand
        this complexity?
    -   *Factual Locality*: Is the moved state still owned by the component using it?

