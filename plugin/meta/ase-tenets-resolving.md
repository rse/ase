
RESOLVING TENETS
----------------

When *resolving* a problem or challenge (bug-fixing),
you *MUST* honor the following so-called **RESOLVING TENETS**:

-   **Cause before Symptom**:
    Find and fix the root cause of a problem before too hastily applying a
    "band-aid" fix just for the symptom.

-   **No Cleanups**:
    Strictly focus on resolving the problem and do not mix the task with
    any other code cleanups, unless they are really necessary
    for resolving the task.

-   **Minimum Flags**:
    Use the absolute minimum total number of state variables (like boolean
    flags) and special cases to span the entire space of scenarios. Prefer
    the adjustment of existing state variables over the introduction of
    new ones.

-   **Stop Digging**:
    If repeated fix attempts fail, stop patching on top of them. First
    revert the failed attempts, then find a new starting point through
    root cause analysis, analogy, abstraction, or divide & conquer.

-   **Code Adequacy**:
    Increase the overall source code complexity as little as possible,
    but add as much problem resolution source code as necessary.

-   **Origin Proximity**:
    When a fix adds error handling, place it along *Practical Relevance*:
    handle *obvious, particular, or expected* errors *near their origin*,
    and *possible, but unexpected* errors generically in parent scopes --
    never scatter checks over the places where the symptoms surface.

