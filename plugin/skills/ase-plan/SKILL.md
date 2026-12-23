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

        If <relation/> is `CANCEL`, continue with item 7.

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
            the following <template/> and continue with item 7:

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

        If the `Tags:` frontmatter key of <plan/> contains tags starting
        with `ase-agent-implementer` or `ase-agent-qualifier`, remove
        them with the `ase_task_edit` tool of the `ase` MCP server, as
        the agents skip a task they have already processed.

    3.  <if condition="<plan/> contains a bullet-point in state `[?]`">
        Do *not* release the plan. Only output the following <template/>
        and continue with item 7:

        <template>
        ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ WARNING: plan has open questions and is **not released** to the fleet
        </template>
        </if>
        <else>
        <skill name="ase:ase-task-status" args="<ase-task-id/>: PLANNED"/>
        </else>
    </if>

6.  **Verify Buildable Plan:**

    The command promises a plan `ase-build` can work on, so check it:

    <expand name="core-changeset"/>

    Set <buildable/> to `true` if <plan-exists/> is `true`, <plan/> has at
    least one bullet-point in state `[ ]`, and <plan-status/> is empty or
    one of `OPEN`, `PLANNING`, `DRAFTED`, `PLANNED`, and `STALLED`, and to
    `false` otherwise.

7.  **Next Command:**

    Pick the *first* matching case:

    -   No plan was created or the user cancelled:
        <expand name="core-next">Next: run `/ase-plan <what>` again to plan the change.</expand>

    -   The task is in work:
        <expand name="core-next">Next: wait until the task is done and check on it with `/ase-tasks <ase-task-id/>`, or run `/ase-plan <what>` without a task id to plan a new one.</expand>

    -   <buildable/> is `false`:
        <expand name="core-next">Next: this plan has nothing to build -- run `/ase-plan <ase-task-id/>: <change>` to add a change.</expand>

    -   The plan was not released because of open questions:
        <expand name="core-next">Next: run `/ase-plan --fleet <ase-task-id/>` in an interactive session to answer the open questions and release the task.</expand>

    -   <getopt-option-fleet/> is `true`:
        <expand name="core-next">Next: start the fleet with `ase agent fleet start` (once: `ase agent fleet init`), and watch the task with `/ase-tasks <ase-task-id/>`.</expand>

    -   Otherwise:
        <expand name="core-next">Next: run `/ase-build` to implement the plan, or `/ase-plan <ase-task-id/>: <change>` to refine it.</expand>
