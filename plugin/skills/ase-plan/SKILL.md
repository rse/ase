---
name: ase-plan
argument-hint: "[--help|-h] [--no-grill|-G] [<id> | <id>: <what> | <what>]"
description: >
    Core command: describe a change as a task plan, clarify its open points
    in a grilling dialog. Use when the user wants to "plan" a change before
    it gets built.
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
    arg2="--no-grill|-G"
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

1.  **Determine Task:**

    1.  Set <what><getopt-arguments/></what>. If <getopt-task/> is not
        empty, call the `ase_task_id(id: "<getopt-task/>", session:
        "<ase-session-id/>")` tool of the `ase` MCP server and set
        <ase-task-id><getopt-task/></ase-task-id>. Then expand:

        <expand name="core-changeset"/>

        Set <plan-closed/> to `true` if <plan-finished/> is `true`, or if
        <ase-project-task-lifecycle/> is `team` and <plan-status/> is
        `IMPLEMENTED`, and to `false` otherwise. Set <relation/> by the
        *first* matching case:

        -   <plan-exists/> is `false`: `NEW`
        -   <plan-closed/> is `true`: `AGAIN`, as a finished task can
            *never* be built again, so its plan *MUST* *NOT* be changed
        -   <getopt-task/> is not empty, or <what/> is empty: `REFINE`
        -   <plan-implemented/> or <ase-headless/> is `true`: `AGAIN`
        -   otherwise: the <result/> of asking the user, where `NEW`
            counts as `AGAIN`:

            <expand name="custom-dialog">
                Plan: How does the request relate to the current task <ase-task-id/>?
                NEW: Create a separate, new task plan.
                REFINE: Refine the plan of the current task.
            </expand>

        If <relation/> is `CANCEL`, continue with item 5.

    2.  <if condition="<relation/> is `NEW`">
        Set <edit-args/> to `<ase-task-id/>: <what/>` if <getopt-task/>
        and <what/> are not empty, to `<ase-task-id/>` if only <what/> is
        empty, and to <what/> if <getopt-task/> is empty.
        </if>

    3.  <if condition="<relation/> is `AGAIN`">
        If <getopt-task/> is not empty, call the `ase_task_newid(title:
        "<getopt-task/>", proposal: "<getopt-task/>")` tool of the `ase`
        MCP server, set <new-id/> to the `id` field of its response, only
        output the following <template/>, and set <edit-args/> to
        `<new-id/>: <what/>`, or to just `<new-id/>` if <what/> is empty:

        <template>
        ⧉ **ASE**: ◉ task: **<getopt-task/>**, ▶ status: **already finished -- planning new task `<new-id/>` instead**
        </template>

        Otherwise, set <new-id>default</new-id>, so `ase-task-edit`
        allocates an id, and set <edit-args><what/></edit-args>. In both
        cases, call the `ase_task_id(id: "<new-id/>", session:
        "<ase-session-id/>")` tool of the `ase` MCP server and set
        <ase-task-id><new-id/></ase-task-id>.
        </if>

    4.  <if condition="<relation/> is `REFINE`">
        1.  If <plan-status/> is `IMPLEMENTING`, `QUALIFYING`, or
            `INTEGRATING`, somebody is working on the task: only output
            the following <template/> and continue with item 5:

            <template>
            ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ ERROR: task is in work (status **<plan-status/>**), its plan cannot be changed now
            </template>

        2.  Set <open-status/> to `OPEN` for the task lifecycle `solo`,
            `PLANNING` for `team`, and `DRAFTED` for `enterprise`. If
            <plan-status/> is neither empty, nor <open-status/>, nor
            `PLANNING`, re-open the task, so it can be built (and no
            agent claims it while its plan changes):

            <skill name="ase:ase-task-status" args="<ase-task-id/>: <open-status/>"/>

        3.  Set <edit-args/> to `--plan REFINE <ase-task-id/>: <what/>`,
            or to just `<ase-task-id/>` if <what/> is empty.
        </if>

2.  **Edit Plan:**

    If <getopt-option-no-grill/> is not `true`, prepend `--quiet ` to
    <edit-args/>, as the plan is shown after the grilling.

    <skill name="ase:ase-task-edit" args="--next DONE <edit-args/>"/>

3.  **Grill Plan:**

    <if condition="<getopt-option-no-grill/> is not equal `true`">
    Set <grill-args>--next DONE</grill-args>, and append ` --auto` to it
    if <ase-headless/> is `true`, as nobody can answer then.

    <skill name="ase:ase-task-grill" args="<grill-args/>"/>

    <skill name="ase:ase-task-view"/>
    </if>

4.  **Verify Buildable Plan:**

    The command promises a plan `ase-build` and `ase-fleet` can work on,
    so check it:

    <expand name="core-changeset"/>

    Set <buildable/> to `true` if <plan-exists/> is `true`, <plan/> has at
    least one bullet-point in state `[ ]`, and <plan-status/> is empty or
    one of `OPEN`, `PLANNING`, `DRAFTED`, `PLANNED`, and `STALLED`, and to
    `false` otherwise.

5.  **Next Command:**

    Pick the *first* matching case:

    -   No plan was created or the user cancelled:
        <expand name="core-next">Next: run `/ase-plan <what>` again to plan the change.</expand>

    -   The task is in work:
        <expand name="core-next">Next: wait until the task is done and check on it with `/ase-tasks <ase-task-id/>`, or run `/ase-plan <what>` without a task id to plan a new one.</expand>

    -   <buildable/> is `false`:
        <expand name="core-next">Next: this plan has nothing to build -- run `/ase-plan <ase-task-id/>: <change>` to add a change.</expand>

    -   <ase-project-task-lifecycle/> is `enterprise`:
        <expand name="core-next">Next: run `/ase-build` to build the plan yourself, or `/ase-fleet` to hand it to the agent fleet.</expand>

    -   Otherwise:
        <expand name="core-next">Next: run `/ase-build` to implement the plan, or `/ase-plan <ase-task-id/>: <change>` to refine it.</expand>
