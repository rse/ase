---
name: ase-fix
argument-hint: "[--help|-h] [--grill|-g] <what>"
description: >
    Core command: make a small change directly, without a task plan. Use
    when the user wants to "fix" or slightly change something right away.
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

<purpose name="ase-fix">
Fix Something Directly
</purpose>

<expand name="getopt"
    arg1="ase-fix"
    arg2="--grill|-g">
    $ARGUMENTS
</expand>

<objective>
*Change* the code base directly, without a task plan.
</objective>

Procedure
---------

1.  **Edit Code:**

    <if condition="<getopt-arguments/> is empty">
    Only output the following <template/> and continue with item 2:

    <template>
    ⧉ **ASE**: ☻ skill: **ase-fix**, ▶ ERROR: expected a description or an issue id
    </template>
    </if>
    <else>
    Set <edit-args><getopt-arguments/></edit-args>, and prepend `--grill `
    to it if <getopt-option-grill/> is `true` and <ase-headless/> is not
    `true`.

    <skill name="ase:ase-code-edit" args="<edit-args/>"/>
    </else>

2.  **Next Command:**

    Pick the *first* matching case:

    -   Nothing was changed:
        <expand name="core-next">Next: run `/ase-fix <what>` with a more concrete description, or `/ase-plan <what>` if the change is larger.</expand>

    -   Otherwise:
        <expand name="core-next">Next: run `/ase-check` to review the change, then `/ase-ship` to commit it.</expand>
