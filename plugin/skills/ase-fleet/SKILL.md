---
name: ase-fleet
argument-hint: "[--help|-h] [--review|-r] [<id>]"
description: >
    Core command: hand the current or given task plan over to the agent
    fleet, which builds it unattended. Use when the user wants a planned
    change to be built by the "fleet" or by "agents" in the background.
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

<purpose name="ase-fleet">
Hand a Plan to the Agent Fleet
</purpose>

<expand name="getopt"
    arg1="ase-fleet"
    arg2="--review|-r"
    arg3="colon-or-bare">
    $ARGUMENTS
</expand>

<objective>
*Release* the task plan to the agent fleet, which then builds it instead
of the user. This command *never* implements the plan and *never* starts
the fleet itself.
</objective>

Procedure
---------

1.  **Determine Task:**

    <if condition="<ase-project-task-lifecycle/> is not equal `enterprise`">
    Only output the following <template/> and continue with item 4:

    <template>
    ⧉ **ASE**: ☻ skill: **ase-fleet**, ▶ ERROR: the agent fleet requires the task lifecycle **enterprise** (configured: **<ase-project-task-lifecycle/>**)
    </template>
    </if>

    <if condition="<getopt-arguments/> is not empty">
    Only output the following <template/> and continue with item 4:

    <template>
    ⧉ **ASE**: ☻ skill: **ase-fleet**, ▶ ERROR: expected a single task `[<id>]` instead of a description
    </template>
    </if>

    If <getopt-task/> is not empty, call the `ase_task_id(id:
    "<getopt-task/>", session: "<ase-session-id/>")` tool of the `ase`
    MCP server and set <ase-task-id><getopt-task/></ase-task-id>.

    <expand name="core-changeset"/>

    Set <refusal/> by the *first* matching case:

    -   <plan-exists/> is `false`: `no plan to build`
    -   <plan-finished/> is `true`: `task is already finished (status **<plan-status/>**)`
    -   <plan-status/> is `IMPLEMENTING`, `QUALIFYING`, or `INTEGRATING`:
        `task is already in work (status **<plan-status/>**)`
    -   <plan-status/> is `IMPLEMENTED`, `QUALIFIED`, or `DEFERRED`:
        `task is already built (status **<plan-status/>**)`
    -   otherwise: empty

    <if condition="<refusal/> is not empty">
    Only output the following <template/> and continue with item 4:

    <template>
    ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ ERROR: <refusal/>
    </template>
    </if>

2.  **Check Plan:**

    Remove contradictions and open points, as no agent can ask back:

    <skill name="ase:ase-task-lint" args="--auto --next DONE"/>

    <expand name="core-changeset"/>

    <if condition="<plan/> contains a bullet-point in state `[?]`">
    Only output the following <template/> and continue with item 4:

    <template>
    ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ WARNING: plan has open questions and is **not released** to the fleet
    </template>
    </if>

3.  **Release Plan:**

    The status comes *last*, as a running agent claims the task at once.

    1.  <expand name="core-branch"/>

    2.  Set <assigned/> to `true` if the `Assignee:` frontmatter key of
        <plan/> is equal <ase-user-id/>, or if this key is present and
        the `Tags:` frontmatter key contains the tag `ase-agent-question`,
        as the agents skip a task assigned to somebody else. Set it to
        `false` otherwise.

    3.  With the `ase_task_edit` tool of the `ase` MCP server, change the
        `Tags:` frontmatter key of the task, if necessary:

        -   Remove all tags starting with `ase-agent-implementer`,
            `ase-agent-qualifier`, `ase-agent-integrator`, or
            `ase-agent-question`, as the agents skip a task they have
            already processed.

        -   Ensure that it contains the tag `fleet-review` if
            <getopt-option-review/> is `true`, and that it does *not*
            contain it otherwise, as it asks the agent `slim-qualifier`
            for a review of the change set after its proof.

    4.  <if condition="<assigned/> is `true`">
        <skill name="ase:ase-task-assign" args="<ase-task-id/>: none"/>
        </if>

    5.  <skill name="ase:ase-task-status" args="<ase-task-id/>: PLANNED"/>

4.  **Next Command:**

    Pick the *first* matching case:

    -   The task lifecycle is not `enterprise`:
        <expand name="core-next">Next: run `/ase-meta-config --scope project set project.task.lifecycle enterprise`, start a new session, and repeat the command, or run `/ase-build` to build the plan yourself.</expand>

    -   There was no plan, or a description was given:
        <expand name="core-next">Next: run `/ase-plan <what>` to plan the change first, then `/ase-fleet` to hand it over.</expand>

    -   The task is already finished:
        <expand name="core-next">Next: run `/ase-plan <what>` to plan a new change.</expand>

    -   The task is already in work:
        <expand name="core-next">Next: wait until the task is done and check on it with `/ase-tasks <ase-task-id/>`.</expand>

    -   The task is already built:
        <expand name="core-next">Next: run `/ase-check` to check the change, or `/ase-plan <ase-task-id/>: <change>` to re-open and extend its plan.</expand>

    -   The plan was not released because of open questions:
        <expand name="core-next">Next: run `/ase-plan <ase-task-id/>` in an interactive session to answer the open questions, then `/ase-fleet` again.</expand>

    -   An invoked skill reported an `ERROR:` or was cancelled:
        <expand name="core-next">Next: resolve the reported problem, then run `/ase-fleet` again.</expand>

    -   Otherwise:
        <expand name="core-next">Next: start the fleet with `ase agent fleet start` unless it is running (once: `ase agent fleet init`), and watch the task with `/ase-tasks <ase-task-id/>`.</expand>
