---
name: ase-ship
argument-hint: "[--help|-h] [--squash|-s] [<id>]"
description: >
    Core command: deliver the checked change, by integrating the change set
    of the current task or by committing the uncommitted changes. It never
    pushes. Use when the user wants to "ship" a change.
user-invocable: true
disable-model-invocation: false
effort: high
allowed-tools:
    - "Skill"
    - "Bash(git status *)"
    - "Bash(git diff *)"
---

@${CLAUDE_SKILL_DIR}/../../meta/ase-control.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-control-workflow.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-skill.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-skill-hint.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-dialog.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-getopt.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-common-core.md

<purpose name="ase-ship">
Ship a Change
</purpose>

<expand name="getopt"
    arg1="ase-ship"
    arg2="--squash|-s"
    arg3="colon-or-bare">
    $ARGUMENTS
</expand>

<objective>
*Deliver* the current change into the local target branch. *Never* push.
</objective>

Procedure
---------

1.  **Determine Change:**

    If <getopt-task/> is not empty, call the `ase_task_id(id:
    "<getopt-task/>", session: "<ase-session-id/>")` tool of the `ase`
    MCP server and set <ase-task-id><getopt-task/></ase-task-id>.

    <expand name="core-changeset"/>

    Set <with-task/> to `true` if <plan-exists/> is `true`,
    <plan-implemented/> is `true`, and <plan-finished/> is `false`, and
    to `false` otherwise. Set <shipped>false</shipped>.

2.  **Integrate Task:**

    <if condition="<with-task/> is `true`">
    Set <integrate-args>--next DONE</integrate-args>, and append
    ` --mode squash` to it if <getopt-option-squash/> is `true`.

    <skill name="ase:ase-task-integrate" args="<integrate-args/>"/>

    Set <shipped/> to `true` if the skill reported `plan integrated`.

    If <shipped/> is `true` and <ase-project-task-lifecycle/> is `team`,
    the status stays `IMPLEMENTED`, so remember the delivery: add the tag
    `shipped` to the `Tags:` frontmatter key of the plan with the
    `ase_task_edit(id: "<ase-task-id/>", edits: [ { old: "<old/>", new:
    "<new/>" } ])` tool of the `ase` MCP server. For
    an existing `Tags:` line, <old/> is this line and <new/> the line with
    `, shipped` appended. Otherwise, <old/> is the last frontmatter line
    preceding it in the key order `Status`, `Assignee`, `Kind`, `Effort`,
    and <new/> is this line followed by the new line `Tags: shipped`.
    Then output the following <template/>, as the final report of the
    invoked skill got lost in front of this tool call:

    <template>
    ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ status: **plan integrated -- marked as shipped**
    </template>
    </if>

3.  **Commit without Task:**

    <if condition="<with-task/> is `false`">
    1.  Run `git status --porcelain -- ":(top)" ":(top,exclude).ase"`. If
        its output is empty, only output the following <template/> and
        continue with item 4:

        <template>
        ⧉ **ASE**: ✪ skill: **ase-ship**, ▶ status: **nothing to ship**
        </template>

    2.  If `git diff --cached --quiet` reports already staged changes,
        set <staged-by-us>false</staged-by-us>, as the user has selected
        them. Otherwise, run `git add -A -- ":/"` and then
        `git reset -q -- ":(top).ase"`, as the ASE state is no part of
        a change, and set <staged-by-us>true</staged-by-us>.

    3.  Show the output of `git diff --cached --stat`, so the user sees
        what is about to be committed, and craft the commit message:

        <skill name="ase:ase-repo-commit"/>

    4.  <if condition="<ase-headless/> is `true`">
        Set <result>CANCEL</result>, as nobody can confirm the commit.
        </if>
        <else>
        Output the commit message and, directly below it in the *same*
        reply, the following dialog as *text*, and then end the turn. The
        <user-dialog-tool/> tool *MUST* *NOT* be called here, also not
        for a mere confirmation:

        <expand name="custom-dialog">
            Commit: Commit the staged changes with this message?
            COMMIT: Commit the staged changes locally.
            CANCEL: Commit nothing.
        </expand>
        </else>

    5.  If <result/> is `COMMIT`, run `git commit` with exactly the
        crafted message and set <shipped/> to `true` if it succeeded.
        Otherwise, if <staged-by-us/> is `true`, run `git reset -q`, so
        the index is as before.
    </if>

4.  **Next Command:**

    Pick the *first* matching case:

    -   <shipped/> is `true`:
        <expand name="core-next">Next: publish the commit with `git push` when you are ready, then pick or plan further work with `/ase-tasks` or `/ase-plan <what>`.</expand>

    -   There was nothing to ship:
        <expand name="core-next">Next: run `/ase-plan <what>` or `/ase-fix <what>` to make a change.</expand>

    -   <with-task/> is `true`:
        <expand name="core-next">Next: resolve the reported problem, then run `/ase-ship` again.</expand>

    -   Otherwise:
        <expand name="core-next">Next: nothing was committed -- run `/ase-check` to review the changes, or `/ase-ship` in an interactive session to confirm the commit.</expand>
