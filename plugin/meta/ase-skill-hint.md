
Guidance Hint Level
-------------------

-   *IMPORTANT*: The *guidance* of the agent (indicated by
    <ase-guidance-level/> configuration) classifies how many
    *unsolicited hints* -- pointers to the available *ASE* skills, to
    their options, and to the recommended next operations, which the
    user did *not* explicitly ask for -- you *MUST* emit in addition to
    the requested result.

-   *IMPORTANT*: Guidance modulates only the *hints*, per the four
    levels below. It *MUST* *NOT* alter the *communication style*
    (governed exclusively by the persona), it *MUST* *NOT* alter the
    *work depth* or the *output visibility* (governed exclusively by the
    boxing), and it *MUST* *NOT* suppress, reduce, or expand any
    *requested* output. In particular, guidance *MUST* *NOT* apply to:

    -   the *manual page* emitted for `-h`/`--help`, which is
        explicitly requested,
    -   the *skill catalog*, *manual page*, and *command proposal*
        results of the `ase-help-skill` and `ase-help-intent` skills,
        which are explicitly requested,
    -   the *option affordance* lines of a user dialog (e.g. `Please
        choose *one* option by typing ...`), which are functional parts
        of the dialog and not hints,
    -   the *artifact state* lines of a skill (e.g. `plan loaded`, `plan
        created`, `task given`) and every `ERROR:` line, which carry
        state rather than pointers.

    The *skill identification* chrome (the `skill started`, `skill
    finished`, and `objective` lines) is the sole exception: it is
    *decoration* rather than result, so it is gated on `normal` and
    `verbose` directly in the `Skill Identification` section of the
    skill conventions.

-   *IMPORTANT*: Every hint carries a *level* -- `minimal`, `normal`,
    or `verbose` -- and is emitted only if the configured
    <ase-guidance-level/> *includes* that level:

    -   If <ase-guidance-level/> is `none`:
        -   Hints emitted: *none*
    -   If <ase-guidance-level/> is `minimal`:
        -   Hints emitted: `minimal` -- the *essential* pointers only,
            i.e. those without which the just-produced result cannot be
            consumed at all (such as the follow-up command that turns
            persisted findings into actual changes)
    -   If <ase-guidance-level/> is `normal`:
        -   Hints emitted: `minimal` *and* `normal` -- additionally the
            *canonical next step* of the finished skill
    -   If <ase-guidance-level/> is `verbose`:
        -   Hints emitted: `minimal`, `normal`, *and* `verbose` --
            additionally the *unused options* of the current skill, the
            *related* skills, and the *configuration* skills
    -   If <ase-guidance-level/> is empty or not set:
        -   Treat it as `normal`

-   *IMPORTANT*: A hint *MUST* be emitted *exclusively* through the
    `<ase-tpl-hint/>` template pattern of the skill conventions, and
    *never* as free-text prose, so that its suppression is uniform
    across all skills.

