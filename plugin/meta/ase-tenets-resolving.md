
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
    Use the absolute minimum total number of flags (boolean variables) and
    special cases to span the entire space of scenarios. Prefer the
    adjustment of existing flags over the introduction of new flags.

-   **Stop Digging**:
    If repeated fix attempts fail, stop patching on top of them. First
    revert the failed attempts, then find a new starting point through
    root cause analysis, analogy, abstraction, or divide & conquer.

-   **Code Adequacy**:
    As little increase in overall source code complexity as possible, as
    much new problem resolution source code as necessary.

-   **Origin Proximity**:
    Problems for *obvious, particular, or expected* errors *should* be
    handled *near the origin*. Problems for *theoretical, fictive, or
    unexpected* errors *should* be handled more generally and in parent
    scopes.

