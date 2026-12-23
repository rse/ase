---
name: ase-tasks
argument-hint: "[--help|-h] [<id>]"
description: >
    Core command: list all tasks, or switch to a task and show its plan. Use
    when the user wants to see or switch the current work.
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

<purpose name="ase-tasks">
See and Switch Tasks
</purpose>

<expand name="getopt"
    arg1="ase-tasks"
    arg2=""
    arg3="colon-or-bare">
    $ARGUMENTS
</expand>

<objective>
*Show* the tasks, or *switch* to a single one.
</objective>

Procedure
---------

1.  **Show Tasks:**

    <if condition="<getopt-arguments/> is not empty">
    Only output the following <template/>, and then list the tasks as
    without any argument:

    <template>
    ⧉ **ASE**: ☻ skill: **ase-tasks**, ▶ WARNING: expected a single task `[<id>]`
    </template>
    </if>

    <if condition="<getopt-task/> is empty">
    <skill name="ase:ase-task-list"/>
    </if>
    <else>
    Set <ase-task-id><getopt-task/></ase-task-id>, and load the task
    *once*, as nothing below changes it:

    <expand name="core-changeset"/>

    If <plan-exists/> is `false`, do *not* switch the task, only output
    the following <template/>, and continue with item 2:

    <template>
    ⧉ **ASE**: ◉ task: **<getopt-task/>**, ▶ ERROR: no such task
    </template>

    Otherwise, invoke:

    <skill name="ase:ase-task-id" args="<getopt-task/>"/>

    <skill name="ase:ase-task-view"/>

    The displayed plan is the result the user asked for, so output it
    *completely*, and continue with item 2 in the *same* reply, without
    any further tool call.
    </else>

2.  **Next Command:**

    Pick the *first* matching case:

    -   The listing shows no task:
        <expand name="core-next">Next: run `/ase-plan <what>` to plan a change.</expand>

    -   The tasks were listed, or the task does not exist:
        <expand name="core-next">Next: run `/ase-tasks <id>` to switch to a task, or `/ase-plan <what>` to plan a new one.</expand>

    -   <plan-finished/> is `true`:
        <expand name="core-next">Next: this task is finished -- run `/ase-plan <what>` to plan a new one.</expand>

    -   <plan-status/> is `PLANNED`:
        <expand name="core-next">Next: the task is released to the fleet -- run `ase agent fleet status` to check on it, or `/ase-build` to build it yourself while no fleet is running.</expand>

    -   <plan-status/> is `IMPLEMENTING`, `QUALIFYING`, or `INTEGRATING`:
        <expand name="core-next">Next: an agent is working on this task -- run `/ase-tasks <ase-task-id/>` again later.</expand>

    -   <plan-implemented/> is `true`:
        <expand name="core-next">Next: run `/ase-check` to check the change, then `/ase-ship` to deliver it.</expand>

    -   Otherwise:
        <expand name="core-next">Next: run `/ase-build` to implement the plan, or `/ase-plan <ase-task-id/>: <change>` to refine it.</expand>
