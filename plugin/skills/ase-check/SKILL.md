---
name: ase-check
argument-hint: "[--help|-h] [--fix|-f] [--deep|-d] [<id>]"
description: >
    Core command: check the change just made, by proving the claims of its
    task plan and by reviewing its change set. Use when the user wants to
    "check" a change before it is shipped.
user-invocable: true
disable-model-invocation: false
effort: high
allowed-tools:
    - "Skill"
    - "Bash(git status *)"
---

@${CLAUDE_SKILL_DIR}/../../meta/ase-control.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-control-workflow.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-skill.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-skill-hint.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-dialog.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-getopt.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-common-core.md

<purpose name="ase-check">
Check a Change
</purpose>

<expand name="getopt"
    arg1="ase-check"
    arg2="--fix|-f --deep|-d"
    arg3="colon-or-bare">
    $ARGUMENTS
</expand>

<objective>
*Check* the current change and give a clear verdict whether it can be
shipped.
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
    to `false` otherwise. Set <review-args>--staged --unstaged</review-args>.
    If <with-task/> is `true` and <plan-changeset/> is `branch:<name/>`,
    set <review-args>--branch <name/></review-args> instead.

    <if condition="<with-task/> is `false` and the output of the command `git status --porcelain -- ":(top)" ":(top,exclude).ase"` is empty">
    Only output the following <template/> and continue with item 6:

    <template>
    ⧉ **ASE**: ✪ skill: **ase-check**, ▶ status: **nothing to check**
    </template>
    </if>

    Set <ignored></ignored> (empty). If <review-args/> starts with
    `--branch`, the change is committed and not on disk, so it can neither
    be fixed nor analyzed in place: set <ignored/> to those of the options
    `--fix` and `--deep` which are `true`, and treat both as `false` from
    now on. Otherwise, if <getopt-option-fix/> is `true`, append ` --auto`
    to <review-args/>.

2.  **Review Change:**

    The review comes first, as its fixes have to be covered by the proof.

    <skill name="ase:ase-repo-review" args="<review-args/>"/>

3.  **Analyze Change:**

    <if condition="<getopt-option-deep/> is equal `true`">
    Set <analyze-args>--staged --unstaged --no-changelog</analyze-args>,
    append ` --auto` if <getopt-option-fix/> is `true`, and invoke:

    <skill name="ase:ase-code-analyze" args="<analyze-args/>"/>
    </if>

4.  **Prove Change:**

    <if condition="<with-task/> is `true` and the `VERIFICATION (WHEN)` section of <plan/> contains a `REG` or `CON` bullet-point in a state other than `[-]` and `[>]`">
    <skill name="ase:ase-task-prove" args="--next DONE"/>
    </if>

5.  **Report Change:**

    <if condition="item 3 or item 4 invoked a skill">
    The final reports of the review and of the analysis belong to the end
    of their skills, and hence got lost in front of the next skill. So
    *now* output the *entire* final report of the review (`REVIEW
    VERDICT`, `CHANGE INTENT`, the findings table or `NO FINDINGS`, and
    any `REVIEW FIXES`), and, if item 4 invoked a skill, also the one of
    the analysis (if any), exactly in the format their skills request.
    *Never* skip this, even if there are no findings.
    </if>

6.  **Next Command:**

    <if condition="<ignored/> is not empty">
    Only output the following <template/>:

    <template>
    ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ WARNING: `<ignored/>` was ignored, as the change is already committed on its branch
    </template>
    </if>

    Pick the *first* matching case, where only the *reported* verdicts
    count. Unless there was nothing to check, output the following
    <template/> *before* expanding its hint, with <check-verdict/> set to
    `DO NOT SHIP` if the text of the hint starts with `Next: do not ship
    yet`, and to `SHIP` otherwise. This is the verdict of the *entire*
    check, so it can differ from the one of the review:

    <template>
    ⧉ **ASE**: **CHECK VERDICT**: **<check-verdict/>**
    </template>

    The cases are:

    -   There was nothing to check:
        <expand name="core-next">Next: run `/ase-plan <what>` or `/ase-fix <what>` to make a change.</expand>

    -   An invoked skill reported an `ERROR:` or was cancelled:
        <expand name="core-next">Next: do not ship yet -- resolve the reported error, then run `/ase-check` again.</expand>

    -   The proof is `NOT PROVEN` or the review verdict is a `REJECT`,
        <review-args/> is `--branch <name/>`, and
        <ase-project-task-lifecycle/> is `team`, where a built plan is
        final and hence can neither be extended nor built again:
        <expand name="core-next">Next: do not ship yet -- run `git switch <name/>`, fix the findings there with `/ase-fix <finding>`, commit, switch back, and run `/ase-check <ase-task-id/>` again.</expand>

    -   The proof is `NOT PROVEN` and <with-task/> is `true`:
        <expand name="core-next">Next: do not ship yet -- run `/ase-fix <finding>` for the failed claim, then `/ase-check` again.</expand>

    -   The review or the analysis reported problems, <review-args/>
        contains `--auto`, and *all* of them were reported as fixed and
        verified (the review verdict is the one *before* the fixes):
        <expand name="core-next">Next: the findings are fixed -- look at the fixes, then run `/ase-ship` to deliver the change.</expand>

    -   The review verdict is a `REJECT`, or the analysis reported
        unfixed problems, and <review-args/> starts with `--branch`:
        <expand name="core-next">Next: do not ship yet -- add the findings with `/ase-plan <ase-task-id/>: <finding>`, then run `/ase-build` again.</expand>

    -   <review-args/> contains `--auto`, and a fix is unresolved,
        regressed, or unverified:
        <expand name="core-next">Next: do not ship yet -- run `/ase-fix <finding>` for each finding which is left, then `/ase-check` again.</expand>

    -   The review verdict is a `REJECT`, or the analysis reported
        unfixed problems:
        <expand name="core-next">Next: do not ship yet -- run `/ase-check --fix` to have the findings fixed, or `/ase-fix <finding>` for a single one.</expand>

    -   Otherwise:
        <expand name="core-next">Next: run `/ase-ship` to deliver the change.</expand>
