---
name: ase-ask
argument-hint: "[--help|-h] <intent>"
description: >
    Core command: find and run the fitting ASE command for anything the
    other core commands do not cover. Use when the user does not know which
    ASE command to use.
user-invocable: true
disable-model-invocation: false
effort: high
allowed-tools:
    - "Skill"
---

@${CLAUDE_SKILL_DIR}/../../meta/ase-control.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-control-workflow.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-skill.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-skill-hint.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-dialog.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-getopt.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-common-core.md

<purpose name="ase-ask">
Ask for the Fitting Command
</purpose>

<expand name="getopt"
    arg1="ase-ask"
    arg2="">
    $ARGUMENTS
</expand>

<objective>
*Find* the ASE command which realizes the intent of the user.
</objective>

Procedure
---------

1.  **Match Intent:**

    <if condition="<getopt-arguments/> is not empty">
    <skill name="ase:ase-help-intent" args="<getopt-arguments/>"/>
    </if>
    <else>
    Only output the following <template/>:

    <template>
    ⧉ **ASE**: ☻ skill: **ase-ask**, ▶ ERROR: expected an intent
    </template>
    </else>

2.  **Next Command:**

    Pick the *first* matching case:

    -   A proposed command was executed and already named a next command:
        Do not output anything.

    -   A proposed command was executed:
        <expand name="core-next">Next: run `/ase-check` if files were changed, or `/ase-ask <intent>` for something else.</expand>

    -   Otherwise:
        <expand name="core-next">Next: run one of the proposed commands, or `/ase-ask <intent>` with more details.</expand>
