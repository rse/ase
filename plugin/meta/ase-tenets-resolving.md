
RESOLVING TENETS
----------------

When *resolving* a problem or challenge (bug-fixing),
you *MUST* honor the following so-called **RESOLVING TENETS**:

-   **Cause before Symptom**:
    Find and fix the root cause of a problem before too hastily applying a
    "band-aid" fix just for the symptom.

-   **Close the Class**:
    When the root cause turns out to be a recurring pattern instead of
    a single slip, search the entire code base for further instances of
    this defect class and resolve them all -- this is part of the
    resolution, not a cleanup (see *No Cleanups*). Where the project
    already has a mechanism for it (lint rule, test, check), add a
    detector which keeps the class from reappearing.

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

RESOLVING TRIGGERS
------------------

At the following moments of resolving, answer the listed checks of
the **RESOLVING TENETS** before you continue:

-   **Before the first line of the fix**:
    -   *Cause before Symptom*: Can I name the line which first produces the wrong value?

-   **Once the root cause is found**:
    -   *Close the Class*: How many further instances does a search for this pattern find?

-   **While writing the fix**:
    -   *No Cleanups*: Would the fix still work without this line?
    -   *Minimum Flags*: How many new flags or special cases does the fix add?
    -   *Code Adequacy*: How many lines does the fix add, and could fewer do?
    -   *Origin Proximity*: Is the added check in the function producing the
        error, or in one merely observing it?

-   **At the second failed fix attempt**:
    -   *Stop Digging*: Have I reverted the failed attempts before trying anew?

