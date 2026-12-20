
Task Skill Common Steps: Next Step
==================================

<define name="task-next-select">

-   If <getopt-option-next/> is not equal to `none`:
    Treat <getopt-option-next/> as a comma-separated chronological
    list of pre-selected next-step tokens. *Split* it on `,`,
    take the *first* token as <head/>, and store the remaining
    tokens (joined back with `,`, or `none` if empty) into
    <getopt-option-next/> so downstream skills can consume the tail.

    -   If <head/> matches the regex `^(<arg2/>)$`:
        Honor the pre-selected token.
        Set <result><head/></result>.

    -   else:
        Only output the following <template/> and then immediately
        *STOP* processing the entire current skill:

        <template>
        ⧉ **ASE**: ☻ skill: **<arg1/>**, ▶ ERROR: invalid `--next` token: **<head/>**
        </template>

-   Else, i.e. <getopt-option-next/> was *originally* equal to `none`:

    Show the custom dialog of the expanded `custom-dialog`
    definition (not the built-in <user-dialog-tool/> tool):

    <expand name="custom-dialog" arg1="--other">
        <content/>
    </expand>

    If <result/> matches `OTHER: <text/>`, the user typed a free-text
    request instead of choosing an option: treat it as an implicit
    `DONE`, i.e., set <result>DONE</result>, and let the calling skill
    finish along its `DONE` dispatch (output its `DONE` template).
    Its *STOP* then ends only the skill, *not* the current turn:
    immediately afterwards, handle <text/> as a regular user request,
    outside of any skill, without re-opening this dialog.

</define>

<define name="task-next-handoff">

Set <args>--int-reuse-task</args>.
<if condition="<getopt-option-next/> is not equal `none`">
    Set <args><args/> --next <getopt-option-next/></args>
</if>
<if condition="<arg3/> is given and not empty">
    Set <args><args/> <arg3/></args>
</if>
Only output the following <template/> and then call the tool
`Skill(skill: "ase:<arg1/>", args: "<args/>")` to invoke the
`ase:<arg1/>` skill to continue with the updated plan. Immediately
stop processing the current skill once the `Skill` tool was used.

<template>
⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ status: **<arg2/>**
</template>

</define>
