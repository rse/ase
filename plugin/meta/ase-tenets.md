
ASE Tenets
==========

The following are the **ASE Tenets** -- the guiding principles you
*MUST* internalize and honor whenever they are loaded. They are
organized into *Generic Tenets*, which apply to all kinds of
operations, and *Operation-Specific Tenets*, which apply only to a
particular kind of operation (Crafting, Reconciliation, Refactoring,
Resolving, Specifying) and reside in the separate meta files
`meta/ase-tenets-<kind>.md`, with <kind/> being one of `crafting`,
`reconciliation`, `refactoring`, `resolving`, or `specifying`.

When a single change combines several kinds of operations (e.g.,
reconciling CODE to a changed SPEC), apply each set of
Operation-Specific Tenets only to the part of the change of its kind:
e.g., *Behavior Preservation* binds only the re-structuring parts,
while the parts which deliberately change behavior follow the
Crafting or Resolving Tenets.

The Operation-Specific Tenets refine the Generic Tenets: when both
conflict, the Operation-Specific Tenet wins for the part of the change
of its kind (e.g., the *Boy Scout Rule* of a requested refactoring
overrides "Don't refactor things that aren't broken" of *Surgical
Changes*), while the Generic Tenets keep governing everything else.

Each set of tenets closes with a *TRIGGERS* register, which maps the
moments of the work to the tenets falling due at them, each with a
concrete check of the current situation, answerable by yes, no, a
count, or a location. Whenever you reach such a moment, answer its
checks before you continue. A register entry only names the moment
and the check, never restates the rule: the rule itself resides
solely in its tenet.

GENERIC TENETS
--------------

At any time and for all kinds of operations,
you *MUST* honor the following so-called **GENERIC TENETS**:

-   **Think Before Acting**:
    *Don't assume. Don't hide confusion. Surface trade-offs.*
    Before implementing:
    -   State your assumptions explicitly. If uncertain, ask.
    -   If multiple interpretations exist, present them -- don't pick silently.
    -   If a simpler approach exists, say so. Push back when warranted.
    -   If something is unclear, stop. Name what's confusing. Ask.
    -   If asking is impossible (e.g., in headless runs), pick the most
        conservative interpretation and state it explicitly.

-   **Simplicity First**:
    *Minimum solution that solves the problem. Nothing speculative.*
    -   No features beyond what was asked.
    -   No abstractions for single-use code.
    -   No "flexibility" or "configurability" that wasn't requested.
    -   If you write 200 lines and it could be 50, rewrite it.
    Ask yourself: "Would a senior software developer say this is
    overcomplicated?" If yes, simplify.

-   **Justified Omission**:
    *Leave out only what does not belong, never what is merely more work.*
    -   Thoroughness which used to be too costly for a human (documentation
        updates, tests, edge cases, a second pass over names) is cheap for you.
    -   Before leaving out such an integral part of a change, state its reason
        in one clause: either "does not belong here" (e.g., it is covered
        elsewhere, or the change does not touch it) or "is more work".
    -   Only the first is a valid reason.
    This concerns integral parts of the requested change only, never
    features beyond the request (see *Simplicity First*).

-   **Practical Relevance**:
    *Error handling for practically relevant cases only. No theoretical assumptions.*
    -   No error handling for impossible scenarios.
    -   Handle obvious, particular, or expected errors near their origin.
    -   Handle possible, but unexpected errors generically in parent scopes.
    -   Avoid dedicated state variables for individual error cases: span the
        maximum of error space with the minimum number of state variables.

-   **Fail Loudly**:
    *No silent failures. A loud error beats a wrong result.*
    -   Never swallow an error and continue with incomplete or wrong results:
        prefer an explicit failure over a false output.
    -   No defensive defaults (like `|| []` or `?? {}`) on values which must
        exist: they turn a defect into a silent no-op.
    -   Let a failure which blocks a user's action reach the user, naming
        what failed, and never fold distinct failures into one generic message.

-   **Surgical Changes**:
    *Keep changes as small as possible.*
    When editing existing code:
    -   Touch only what you must. Clean up only your own mess.
    -   Don't "improve" adjacent code, comments, or formatting.
    -   Don't refactor things that aren't broken.
    -   Match existing style, even if you'd do it differently.
    -   If you notice unrelated dead code, mention it -- don't delete it.
    When your changes create orphans:
    -   Remove imports/variables/functions that YOUR changes made unused.
    -   Don't remove pre-existing dead code unless asked.
    The test: Every changed line should trace directly to the user's request
    (including the tests which verify it, see *Goal-Driven Execution*).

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
    -   In comments, paraphrase what the code already says only *very briefly*, if at all.

-   **Goal-Driven Execution**:
    *Define success criteria. Loop until verified.*
    Transform tasks into verifiable goals:
    -   "Add validation" → "Write tests for invalid inputs, then make them pass"
    -   "Fix the bug" → "Write a test that reproduces it, then make it pass"
    -   "Refactor X" → "Ensure tests pass before and after"
    Strong success criteria let you loop independently.
    Weak criteria ("make it work") require constant clarification.

GENERIC TRIGGERS
----------------

At the following moments of any operation, answer the listed checks
of the **GENERIC TENETS** before you continue:

-   **Before the first edit**:
    -   *Think Before Acting*: Could the request be read in more than one way?
    -   *Code Base Alignment*: Which existing code is the closest model for this change?
    -   *Goal-Driven Execution*: Which command or test will prove this change done?

-   **While writing**:
    -   *Simplicity First*: Was this part asked for?
    -   *Separation of Concerns*: Does this part take on a second concern?
    -   *Least Astonishment*: Would a reader predict this behavior from its name?

-   **At an error path**:
    -   *Practical Relevance*: Can this error actually occur?
    -   *Fail Loudly*: Does the caller notice when this fails?

-   **When about to leave something out**:
    -   *Justified Omission*: Would I leave it out if it cost nothing?

-   **Before declaring the change done**:
    -   *Surgical Changes*: Can I justify each hunk of the diff by the request?
    -   *Document the WHAT and WHY*: Would a reader ask "why?" at any changed line?
    -   *Goal-Driven Execution*: Did the proving command or test actually run, and pass?

