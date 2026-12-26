---
name: ase-build
argument-hint: "[--help|-h] [--branch|-b] [<id>]"
description: >
    Core command: implement the current or given task plan. Use when the
    user wants to "build" a planned change.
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

<purpose name="ase-build">
Build a Planned Change
</purpose>

<expand name="getopt"
    arg1="ase-build"
    arg2="--branch|-b"
    arg3="colon-or-bare">
    $ARGUMENTS
</expand>

<objective>
*Build* the change described by the task plan.
</objective>

Procedure
---------

1.  **Determine Task:**

    <if condition="<getopt-arguments/> is not empty">
    Only output the following <template/> and continue with item 4:

    <template>
    ⧉ **ASE**: ☻ skill: **ase-build**, ▶ ERROR: expected a single task `[<id>]` instead of a description
    </template>
    </if>

    If <getopt-task/> is not empty, call the `ase_task_id(id:
    "<getopt-task/>", session: "<ase-session-id/>")` tool of the `ase`
    MCP server and set <ase-task-id><getopt-task/></ase-task-id>.

    <expand name="core-changeset"/>

    <if condition="<plan-exists/> is `false`">
    Only output the following <template/> and continue with item 4:

    <template>
    ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ ERROR: no plan to build
    </template>
    </if>

    <if condition="<plan-finished/> is `true`, or <ase-project-task-lifecycle/> is `team` and <plan-status/> is `IMPLEMENTED`">
    Only output the following <template/> and continue with item 4:

    <template>
    ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ ERROR: task is already finished (status **<plan-status/>**)
    </template>
    </if>

2.  **Select Branch:**

    <if condition="<getopt-option-branch/> is equal `true`">
    <expand name="core-branch"/>
    </if>

3.  **Implement Plan:**

    <skill name="ase:ase-task-implement" args="--next DONE"/>

4.  **Next Command:**

    Pick the *first* matching case:

    -   There was no plan, or a description was given:
        <expand name="core-next">Next: run `/ase-plan <what>` to plan the change first, or `/ase-fix <what>` for a small change without a plan.</expand>

    -   The task is already finished:
        <expand name="core-next">Next: run `/ase-plan <what>` to plan a new change.</expand>

    -   The plan was refused because of its status:
        <expand name="core-next">Next: run `/ase-check` if the change is built already, or `/ase-plan <ase-task-id/>: <change>` to re-open and extend its plan.</expand>

    -   The implementation failed or left open points:
        <expand name="core-next">Next: resolve the reported points with `/ase-plan <ase-task-id/>: <change>`, then run `/ase-build` again.</expand>

    -   Otherwise:
        <expand name="core-next">Next: run `/ase-check` to prove and review the change.</expand>
