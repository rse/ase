---
name: ase-plan
argument-hint: "[--help|-h] [--no-grill|-G] [--fleet|-f] [<id> | <id>: <what> | <what>]"
description: >
    Core command: describe a change as a task plan, clarify its open points
    in a grilling dialog, and optionally release it to the agent fleet. Use
    when the user wants to "plan" a change before it gets built.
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

<purpose name="ase-plan">
Plan a Change
</purpose>

<expand name="getopt"
    arg1="ase-plan"
    arg2="--no-grill|-G --fleet|-f"
    arg3="colon-or-bare">
    $ARGUMENTS
</expand>

<objective>
*Plan* a change as a task plan which leaves no decision open, so that
either the user or the agent fleet can build it.

By invoking this command, the user asks for an *ASE task plan*, stored in
the task store of the project through the skills below. This is *not* a
request for a plan document of the agent harness (like a plan file for a
review in a sidebar), so guidance on such documents does not apply here.
</objective>

Procedure
---------

1.  **Check Fleet Precondition:**

    <if condition="<getopt-option-fleet/> is equal `true` and <ase-project-task-lifecycle/> is not equal `enterprise`">
    Only output the following <template/> and then *STOP*, after
    expanding the hint:

    <template>
    ⧉ **ASE**: ☻ skill: **ase-plan**, ▶ ERROR: `--fleet` requires the task lifecycle **enterprise** (configured: **<ase-project-task-lifecycle/>**)
    </template>

    <expand name="core-next">
    Next: run `/ase-meta-config --scope project set project.task.lifecycle enterprise`, start a new session, and repeat the command, or plan without `--fleet`.
    </expand>
    </if>

2.  **Determine Task:**

    1.  Set <what><getopt-arguments/></what>. If <getopt-task/> is not
        empty, set <edit-args/> to `<getopt-task/>: <what/>`, or to just
        `<getopt-task/>` if <what/> is empty, and
        <task-exists/> to whether
        `ase_task_load(id: "<getopt-task/>")` returns a plan. If both
        <task-exists/> is `true` and <what/> is not empty, prepend
        `--plan REFINE ` to <edit-args/>. Then skip the next sub-step.

    2.  Otherwise, set <edit-args><what/></edit-args> and expand the
        following for the current task:

        <expand name="core-changeset"/>

        <if condition="<plan-exists/> is `true` and <what/> is not empty">
        A new request must neither overwrite nor silently change another
        plan. If <plan-finished/> is `true`, <plan-implemented/> is
        `true`, or <ase-headless/> is `true`, set
        <result>NEW</result>. Otherwise, ask the user:

        <expand name="custom-dialog">
            Plan: How does the request relate to the current task <ase-task-id/>?
            NEW: Create a separate, new task plan.
            REFINE: Refine the plan of the current task.
        </expand>

        If <result/> is `NEW`, call the `ase_task_id(id: "default",
        session: "<ase-session-id/>")` tool of the `ase` MCP server and
        set <ase-task-id>default</ase-task-id>, so a new id is allocated.
        If <result/> is `REFINE`, prepend `--plan REFINE ` to
        <edit-args/>. If <result/> is `CANCEL`, continue with item 6.
        </if>

3.  **Edit Plan:**

    If <getopt-option-no-grill/> is not `true`, prepend `--quiet ` to
    <edit-args/>, as the plan is shown after the grilling.

    <skill name="ase:ase-task-edit" args="--next DONE <edit-args/>"/>

4.  **Grill Plan:**

    <if condition="<getopt-option-no-grill/> is not equal `true`">
    Set <grill-args>--next DONE</grill-args>, and append ` --auto` to it
    if <ase-headless/> is `true`, as nobody can answer then.

    <skill name="ase:ase-task-grill" args="<grill-args/>"/>

    <skill name="ase:ase-task-view"/>
    </if>

5.  **Release to Fleet:**

    <if condition="<getopt-option-fleet/> is equal `true`">
    1.  Remove contradictions and open points, as no agent can ask back:

        <skill name="ase:ase-task-lint" args="--auto --next DONE"/>

    2.  <expand name="core-changeset"/>
        <expand name="core-branch"/>

    3.  <if condition="<plan/> contains a bullet-point in state `[?]`">
        Do *not* release the plan. Only output the following <template/>
        and continue with item 6:

        <template>
        ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ WARNING: plan has open questions and is **not released** to the fleet
        </template>
        </if>
        <else>
        <skill name="ase:ase-task-status" args="<ase-task-id/>: PLANNED"/>
        </else>
    </if>

6.  **Next Command:**

    Pick the *first* matching case:

    -   No plan was created or the user cancelled:
        <expand name="core-next">Next: run `/ase-plan <what>` again to plan the change.</expand>

    -   The plan was not released because of open questions:
        <expand name="core-next">Next: run `/ase-plan --fleet <ase-task-id/>` in an interactive session to answer the open questions and release the task.</expand>

    -   <getopt-option-fleet/> is `true`:
        <expand name="core-next">Next: start the fleet with `ase agent fleet start` (once: `ase agent fleet init`), and watch the task with `/ase-tasks <ase-task-id/>`.</expand>

    -   Otherwise:
        <expand name="core-next">Next: run `/ase-build` to implement the plan, or `/ase-plan <ase-task-id/>: <change>` to refine it.</expand>
