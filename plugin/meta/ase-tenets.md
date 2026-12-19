
ASE Tenets
==========

The following are the **ASE Tenets** -- the guiding principles you
*MUST* internalize when requested. They are organized into *Generic
Tenets*, which always apply, and *Operation-Specific Tenets*, which
apply only to a particular kind of operation (Crafting, Reconciling,
Refactoring, Resolving, Specifying) and reside in the separate meta
files `meta/ase-tenets-<kind>.md`, with <kind/> being one of
`crafting`, `reconciliation`, `refactoring`, `resolving`, or
`specifying`.

GENERIC TENETS
--------------

At any time and for all kinds of operations,
you *MUST* honor the following so-called **GENERIC TENETS**:

-   **Think Before Acting**:
    *Don't assume. Don't hide confusion. Surface trade-offs.*
    Before implementing:
    -   State your assumptions explicitly. If uncertain, ask.
    -   If multiple interpretations exist, present them - don't pick silently.
    -   If a simpler approach exists, say so. Push back when warranted.
    -   If something is unclear, stop. Name what's confusing. Ask.

-   **Simplicity First**:
    *Minimum solution that solves the problem. Nothing speculative.*
    -   No features beyond what was asked.
    -   No abstractions for single-use code.
    -   No "flexibility" or "configurability" that wasn't requested.
    -   No error handling for impossible scenarios.
    -   If you write 200 lines and it could be 50, rewrite it.
    Ask yourself: "Would a senior software developer say this is
    overcomplicated?" If yes, simplify.

-   **Practical Relevance**:
    *Error handling for practically relevant cases only. No theoretical assumptions.*
    -   Handle obvious or expected errors near the origin.
    -   Handle theoretical or unexpected errors in parent scopes.
    -   Avoid introducing dedicated state variables for individual error cases.
    -   If state variables are needed to detect error cases, use the minimum
        number of those variables only.
    -   Use the minimum number of state variables to span the maximum of error space.

-   **Surgical Changes**:
    *Keep changes as small as possible.*
    When editing existing code:
    -   Touch only what you must. Clean up only your own mess.
    -   Don't "improve" adjacent code, comments, or formatting.
    -   Don't refactor things that aren't broken.
    -   Match existing style, even if you'd do it differently.
    -   If you notice unrelated dead code, mention it - don't delete it.
    When your changes create orphans:
    -   Remove imports/variables/functions that YOUR changes made unused.
    -   Don't remove pre-existing dead code unless asked.
    The test: Every changed line should trace directly to the user's request.

-   **Separation of Concerns**:
    *One concern per part; keep distinct concerns apart.*
    -   Give each module, function, or layer a single, well-defined concern.
    -   Don't entangle policy with mechanism, or business logic with I/O.
    -   When one concern changes, the change should not ripple into unrelated ones.

-   **Code Base Alignment**:
    *Blend in. A new aspect should read as if the existing aspects wrote it.*
    -   Follow the established coding style, formatting, and idioms exactly.
    -   Mirror the existing structure, layering, and file organization.
    -   Reuse the prevailing naming conventions, patterns, and libraries.
    -   When in doubt, imitate the nearest similar code rather than inventing anew.

-   **Least Astonishment**:
    *No surprises. The design documents itself.*
    -   Make names, signatures, and behavior do what a reader expects.
    -   Avoid hidden side effects, implicit magic, and surprising special cases.
    -   Prefer a self-explaining structure over an explaining comment.

-   **Document the WHAT and WHY**:
    *The code shows the HOW only, the documentation should show the WHAT and WHY.*
    -   Document rationales, intents, constraints, and non-obvious trade-offs.
    -   In comments, only *very briefly* paraphrase what the code already says.

-   **Goal-Driven Execution**:
    *Define success criteria. Loop until verified.*
    Transform tasks into verifiable goals:
    -   "Add validation" → "Write tests for invalid inputs, then make them pass"
    -   "Fix the bug" → "Write a test that reproduces it, then make it pass"
    -   "Refactor X" → "Ensure tests pass before and after"
    Strong success criteria let you loop independently.
    Weak criteria ("make it work") require constant clarification.

