---
name: ase-task-implement
argument-hint: "[--help|-h] [--next|-n <option>[,...]] [--worktree|-w <name>] [--source|-s <source>] [--changeset|-c <changeset>] [--draft|-d] [--candidate|-C <n>] [--no-cleanup|-K] [--stateless|-S] [--ground|-G] [--review|-r] [--unsecure|-U] [<id>]"
description: >
    Implement current or given task plan, optionally as an implementation
    draft or competing candidate attachment only. Use when the user calls to
    "implement", "realize", "draft", "dry-run", or "test-drive" the "task",
    "plan", "spec", or "specification".
user-invocable: true
disable-model-invocation: false
effort: xhigh
---

@${CLAUDE_SKILL_DIR}/../../meta/ase-control.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-control-worktree.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-skill.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-skill-hint.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-skill-boxing.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-skill-boxed.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-getopt.md

<purpose name="ase-task-implement">
Implement a Task Plan
</purpose>

<expand name="getopt"
    arg1="ase-task-implement"
    arg2="--next|-n=(none|DONE|EDIT|INTEGRATE|DELETE)... --worktree|-w= --source|-s= --changeset|-c= --draft|-d --candidate|-C= --no-cleanup|-K --stateless|-S --ground|-G --review|-r --unsecure|-U --int-reuse-task"
    arg3="colon-or-bare">
    $ARGUMENTS
</expand>

<objective>
*Implement* the task plan by creating a corresponding, complete
*change set* from its *source* into its *changeset* location.
</objective>

@${CLAUDE_SKILL_DIR}/../../meta/ase-format-task.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-common-task-io.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-tenets.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-common-code.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-common-changeset.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-common-decision.md

Procedure
---------

<define name="meta-load">
The definitions needed only in certain situations are loaded *on demand*:
unless already done earlier in the current skill run, use the `Read`
tool to read the files <arg1/>, each with its file path formed by
joining <ase-plugin-root/> and the file name with exactly *one* `/`
separator, and honor their rules and definitions in the following.
Do not output anything.
</define>

1.  **Determine Task:**

    1.  Set <instruction><getopt-arguments/></instruction> initially, with any
        leading and trailing whitespace stripped.
        Inherit the always existing <ase-task-id/> from the current context.
        Inherit the always existing <ase-session-id/> from the current context.
        Do not output anything.

    2.  React on task id:

        <expand name="task-react-id" arg1="ase-task-implement"></expand>

    3.  Resolve the draft shorthand: if <getopt-option-draft/> is `true`
        and <getopt-option-changeset/> is not empty, only output the
        following <template/> and then immediately *STOP* processing the
        entire current skill:

        <template>
        ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ ERROR: options `--draft` and `--changeset` are mutually exclusive
        </template>

        Otherwise, if <getopt-option-draft/> is `true`, set
        <getopt-option-changeset>attachment:draft</getopt-option-changeset>,
        so the change set lands as the *implementation draft* in the
        attachment `draft` of the plan only. Do not output anything.

    4.  Resolve the candidate shorthand: set
        <candidate>false</candidate>. If <getopt-option-candidate/> is
        not empty, set <problem></problem> (empty) and then set it to the
        first of the following reasons which applies:

        -   `options --candidate and --draft are mutually exclusive`, if
            <getopt-option-draft/> is `true`.

        -   `options --candidate and --changeset are mutually exclusive`,
            if <getopt-option-changeset/> is not empty.

        -   `option --candidate requires a number from 1 to 9`, if
            <getopt-option-candidate/> is not a single digit from `1` to
            `9`.

        <if condition="<problem/> is not empty">
        Only output the following <template/> and then immediately *STOP*
        processing the entire current skill:

        <template>
        ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ ERROR: <problem/>
        </template>
        </if>

        Otherwise, still only if <getopt-option-candidate/> is not empty,
        set <candidate>true</candidate> and
        <getopt-option-changeset>attachment:candidate-<getopt-option-candidate/></getopt-option-changeset>,
        so the change set lands as one of several *competing*
        implementations in an own attachment of the plan only, leaving
        the body, the checkboxes, and the status of the plan *untouched*,
        as `ase-task-compete` selects the winner later. Do not output
        anything.

2.  **Determine Operation:**

    1.  Determine the current task plan content:

        <expand name="task-load-content"></expand>

    2.  If the <task-content/> is still empty, complain and tell the user to
        use the `ase-task-edit` skill first to create a task plan. Then
        immediately stop processing this skill.

    3.  <if condition="<getopt-option-stateless/> is not equal `true`, <ase-project-task-lifecycle/> is `team` or `enterprise`, and the effective status of <task-content/> -- the value of its `Status:` frontmatter key, or the initial state of the model (`PLANNING` for `team`, `DRAFTED` for `enterprise`) if absent -- is not one of the *implementable* states: `PLANNING`, `STALLED`, and `IMPLEMENTING` for `team`, resp. `DRAFTED`, `PLANNED`, `STALLED`, and `IMPLEMENTING` for `enterprise`, plus, only if <candidate/> is `true`, `IMPLEMENTED` for `team`, resp. `IMPLEMENTED` and `DECLINED` for `enterprise`">
        Only a not yet implemented plan can be implemented, where an
        `IMPLEMENTING` one was set by the agent which claimed the task,
        while a candidate can also be created afterwards, as it leaves
        the status untouched and its winner might not be selected yet.
        Set <status/> to the effective status and <expected/> to the
        implementable states of the model other than `IMPLEMENTING`,
        each in bold and joined with `, ` and a final `, or `. Only
        output the following <template/>, directly followed by the hint,
        and then immediately *STOP* processing the entire current skill,
        leaving the plan and the artifacts *untouched*:

        <template>
        ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ ERROR: plan with status **<status/>** cannot be implemented (expected <expected/>)
        </template>

        <ase-tpl-hint level="minimal">
        Run `/ase-task-implement --stateless` to implement the plan regardless of its status.
        </ase-tpl-hint>
        </if>

    4.  Internalize the tenets stated by the plan:

        <expand name="code-tenets-from-plan"></expand>

3.  **Prepare Source and Changeset:**

    The *source* (code basis) and the *changeset* (location of the
    change set) are controlled by the `Source:` and `Changeset:`
    frontmatter keys of the plan, which the `--source` and
    `--changeset` options override *ad-hoc* without changing the plan.
    The `worktree` value of the source refers to the *origin working
    copy* the skill was started in, the `worktree` value of the
    changeset to the *context worktree*, selected by the `--worktree`
    option (both are the same without `--worktree`). A context worktree
    created by `--worktree` carries its *own* branch, which starts at
    the source, so the source branch itself is never checked out there
    and stays available as the integration target.

    1.  Set <task-source/> to <getopt-option-source/> if it is not
        empty, otherwise to the value of the `Source:` frontmatter key
        of <task-content/>, or to the configured default
        <ase-project-task-default-source/> if the key is absent, and
        parse it:

        <expand name="changeset-value"
            arg1="Source"
            arg2="<task-source/>"
            arg3="`worktree`, `branch`"
            arg4="◉ task: **<ase-task-id/>**"></expand>

        Set <source-type><value-type/></source-type> and
        <source-name><value-name/></source-name>.

    2.  Set <task-changeset/> to <getopt-option-changeset/> if it is not
        empty, otherwise to the value of the `Changeset:` frontmatter key
        of <task-content/>, or to the configured default
        <ase-project-task-default-changeset/> if the key is absent, and
        parse it:

        <expand name="changeset-value"
            arg1="Changeset"
            arg2="<task-changeset/>"
            arg3="`worktree`, `branch`, `attachment`"
            arg4="◉ task: **<ase-task-id/>**"></expand>

        Set <changeset-type><value-type/></changeset-type> and
        <changeset-name><value-name/></changeset-name>.

        <if condition="<candidate/> is not `true`, <task-changeset/> is not `attachment:draft`, and the backmatter of <task-content/> contains an attachment block with the `Type` key value `text/x-diff; charset=utf-8; kind="draft"`, whose `Desc` key carries no `merged <commit/>` value">
        The plan carries an undelivered *implementation draft*, which
        only an `attachment:draft` changeset builds upon, so this run
        *ignores* it and implements the plan from scratch into
        <task-changeset/>. Only output the following <template/>,
        directly followed by the hint, and then *continue* processing:

        <template>
        ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ WARNING: implementation draft attachment is **ignored** for changeset **<task-changeset/>**
        </template>

        <ase-tpl-hint level="minimal">
        Use `/ase-task-implement --draft` to build upon the draft, or `/ase-task-integrate --draft` to deliver it.
        </ase-tpl-hint>
        </if>

    3.  Determine the *source commit* <source-commit/>: if
        <source-type/> is `worktree`, capture the output of the command
        `git rev-parse --verify HEAD` (the skill runs inside the origin
        working copy); if it is `branch`, capture the output of the
        command `git rev-parse --verify --quiet "refs/heads/<source-name/>"`.
        Set <git-repo>true</git-repo>. If the command fails:

        -   <if condition="<source-type/> is `worktree`, <changeset-type/> is `worktree`, and <getopt-option-worktree/> is empty">
            The change set stays uncommitted in the directory the skill
            was started in, so *no* source commit is needed: set
            <source-commit></source-commit> (empty) and *continue*
            processing *without* asking the user. If the error message is
            `not a git repository`, additionally set
            <git-repo>false</git-repo> and only output the following
            <template/>:

            <template>
            ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ status: **no Git repository -- implementing in current directory**
            </template>

            If <getopt-option-review/> is `true`, set
            <getopt-option-review>false</getopt-option-review>, as the
            review needs a commit to compare against, and only output the
            following <template/>:

            <template>
            ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ WARNING: option `--review` is **ignored** without a Git commit
            </template>
            </if>

        -   <else>
            Set <problem/> to `source **<task-source/>** does not exist`
            if <source-type/> is `branch`, or to `a Git repository with
            at least one commit is required for a separate worktree,
            branch, or attachment` otherwise. Only output the following
            <template/> and then immediately *STOP* processing the entire
            current skill, leaving the working copy *untouched* (so a bad
            source never leaves a context worktree behind):

            <template>
            ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ ERROR: <problem/>
            </template>
            </else>

    4.  <if condition="<getopt-option-worktree/> is not empty and <changeset-type/> is not `worktree`">
        The context worktree serves the `worktree` changeset only, so a
        `branch:` or `attachment:` changeset would leave it unused (e.g.
        on a mistyped option). Only output the following <template/> and
        then immediately *STOP* processing the entire current skill,
        leaving the working copy *untouched*:

        <template>
        ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ ERROR: option `--worktree` requires a `worktree` changeset (got **<task-changeset/>**)
        </template>
        </if>

        <if condition="<git-repo/> is `false`">
        Set <origin-dir/> to the output of the command `pwd`, and set
        <context-dir><origin-dir/></context-dir> and
        <context-label>.</context-label>. Do not output anything.
        </if>
        <else>
        Prepare the context worktree, whose own branch -- if created
        together with it -- starts at <source-commit/>:

        <expand name="changeset-context"
            arg1="<getopt-option-worktree/>"
            arg2="◉ task: **<ase-task-id/>**"
            arg3="false"
            arg4="true"
            arg5="<source-commit/>"></expand>
        </else>

    5.  Determine the *work directory* <work-dir/> -- the worktree in
        which the implementation happens -- according to <changeset-type/>:

        -   `worktree`: The change set stays *uncommitted* in the context
            worktree, so set <work-dir><context-dir/></work-dir>.

            -   <if condition="<context-dir/> differs from <origin-dir/>">
                The context worktree carries its *own* branch: a freshly
                created one already starts at <source-commit/>, while a
                reused one keeps its own base, so earlier work in it is
                *continued*. The source branch is *never* checked out in
                the context worktree (it may be checked out in the origin
                working copy, and it is the integration target of
                `Target: source`), so nothing is switched. Do not output
                anything.
                </if>

            -   <elseif condition="<source-type/> is `branch` and the branch checked out in <origin-dir/> (according to the command `git branch --show-current`) differs from <source-name/>">
                The origin working copy is *switched* to <source-name/>
                in place: if the command `git status --porcelain` reports
                any output, switching would drag the uncommitted changes
                onto the other branch, so only output the following
                <template/>, directly followed by the hint, and then
                immediately *STOP* processing the entire current skill,
                leaving the working copy *untouched*:

                <template>
                ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ ERROR: working copy has uncommitted changes -- cannot switch to branch **<source-name/>** in place
                </template>

                <ase-tpl-hint level="minimal">
                Commit or stash the uncommitted changes first, or use `--worktree <name>` to implement inside an isolated worktree instead.
                </ase-tpl-hint>

                Otherwise, run the command
                `git switch "<source-name/>"`, and, if it fails (e.g.
                because the branch is checked out in another worktree),
                only output the following <template/> and then
                immediately *STOP* processing the entire current skill:

                <template>
                ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ ERROR: branch **<source-name/>** failed to switch
                </template>

                Otherwise, only output the following <template/>:

                <template>
                ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ⎇ branch: **<source-name/>**, ▶ status: **branch switched**
                </template>
                </elseif>

        -   `branch`: Load and perform the steps of this changeset:

            <expand name="meta-load"
                arg1="`skills/ase-task-implement/branch.md`"></expand>

            <expand name="branch-prepare"/>

        -   `attachment`: Load and perform the steps of this changeset:

            <expand name="meta-load"
                arg1="`skills/ase-task-implement/attachment.md`"></expand>

            <expand name="attachment-prepare"/>

4.  **Create Implementation:**

    1.  <if condition="<candidate/> is not `true`, <getopt-option-stateless/> is not equal `true`, and <ase-project-task-lifecycle/> is `team` or `enterprise`">
        Mark the plan as being implemented: unless the effective status
        of step 2.3 is already `IMPLEMENTING` (set by the agent which
        claimed the task), call the `ase_task_status(id:
        "<ase-task-id/>", status: "IMPLEMENTING")` tool of the `ase` MCP
        server, which changes the `Status:` key only (reachable from all
        implementable states of the pre-check of step 2.3 above), without
        sending the plan and without refreshing its `Modified:` key. Do
        not output anything.
        </if>

    2.  Perform a *final implementation* of the task plan inside
        <work-dir/> by modifying the *artifacts* with a corresponding,
        complete *change set*, following and honoring the task plan in
        <task-content/>:

        <expand name="changeset-land" arg1="<work-dir/>"></expand>

        <if condition="<getopt-option-review/> is equal `true`">
        <expand name="meta-load"
            arg1="`meta/ase-control-subagent.md` and `skills/ase-task-implement/review.md`"></expand>

        <expand name="review-baseline"/>
        </if>

        <if condition="<getopt-option-ground/> is equal `true`">
        <expand name="meta-load"
            arg1="`meta/ase-control-subagent.md` and `meta/ase-common-ground.md`"></expand>

        Ground the implementation *before* modifying any artifact, where
        <dimensions/> is `WHAT HOW WHEN` if <task-content/> contains a
        `##  VERIFICATION (WHEN)` section heading, or `WHAT HOW`
        otherwise, as then no verification takes place:

        <expand name="ground"
            arg1="the task plan in <task-content/>"
            arg2="<work-dir/>"
            arg3="<dimensions/>"></expand>
        </if>

        <if condition="<task-kind/> is `SPECIFYING`, or the task plan otherwise creates, revises, or removes statements of `SPEC` artifacts">
        The `SPEC` artifacts are in scope, so load their format contract,
        the SpecBook models and formats and their project instantiation:

        <expand name="meta-load"
            arg1="`meta/ase-format-specbook.md` and `meta/ase-format-spec.md`"></expand>

        Keep every changed `SPEC` artifact conformant to the `SPEC`
        format (structure, object kinds, properties, ids, `[[xxx]]`
        references, and the `Modified:` timestamp rule). Read the
        **SpecBook SCHEMA Model** of the project (resolved as described in
        `ase-format-spec.md`) to learn the allowed object kinds,
        properties, nestings, and value constraints, and resolve the
        `SPEC` artifacts by running the command
        `ase artifact list --kind spec` *once* with <work-dir/> as its
        working directory and parsing its `- <file/>` output lines into
        the file list -- the `ase_artifact_list` tool always resolves
        against the *project* working copy and hence *MUST* *NOT* be used
        here. Do not output anything.
        </if>

        Start collecting the decisions you take on your own while
        implementing:

        <expand name="decision-collect" arg1="the task plan" arg2="true"></expand>

        Set <open-points></open-points> (empty). It collects, one entry
        each, whatever ends up waiting for the *user*.

        Whenever a point of the plan turns out to be *wrong* -- it
        contradicts the artifacts, the `SPEC` artifacts it does not
        explicitly revise, or another point, a consumed interface does
        not match the one produced by another point, or a stated command
        cannot work -- *rule* on the *smallest* change which satisfies
        the intent of the plan and stays consistent with the `SPEC`
        artifacts, realize it, and collect it as a *deviation* in
        <decisions/>, instead of either silently doing something else or
        stopping.

        The implementation is *complete or it is not done*: you *MUST*
        *NEVER* conclude this step while any point of the task plan is
        still unimplemented -- not because the change set already grew
        large, not because the remaining points look secondary or
        cosmetic, and not because an open question stands in the way.
        Work through *every* point of the plan within this single run.

        Open questions therefore *MUST* *NOT* end the run: whenever the
        plan leaves a detail undecided or admits several defensible
        alternatives, *decide it yourself* -- picking what best fits the
        surrounding artifacts and the internalized tenets -- and collect
        the decision in <decisions/> as defined by `decision-collect`,
        instead of asking the user and stopping. Only a *genuine
        blocker*, which no defensible assumption can bridge (a missing
        credential, an inaccessible external system, an operation
        withheld for safety as described below, or a plan so broken
        that *every* way to realize it would be a mere guess), may leave
        a point unimplemented; append such a point to <open-points/>
        instead, naming what remains open and why. Append to
        <open-points/> as well whatever else now waits for the user once
        this run ends -- follow-ups you deliberately left out of scope,
        each with its reason, and results which genuinely need their
        review.

        <if condition="<getopt-option-unsecure/> is not equal `true`">
        Discarding the change set does *not* undo every operation, so you
        *MUST* *NEVER* *perform* any of the following operations on your
        own, even if a point of the plan explicitly demands it:

        -   *irreversible* or *destructive* operations, like deleting or
            overwriting data, databases, or files outside the change set,
            dropping database objects, force-pushing, or rewriting the
            Git history,

        -   *security-sensitive* actions, like creating, rotating,
            revoking, or exposing credentials, keys, or tokens, changing
            the permissions, access controls, or security configuration
            of systems, or disabling security checks,

        -   *side effects outside* of <work-dir/>, like pushing to,
            merging into, or deleting shared branches, publishing
            packages or releases, deploying, or modifying external
            systems or services.

        Changing the artifacts of the change set which merely *realize*
        such an operation (e.g. a migration script dropping a table) is
        fine -- only *executing* it is forbidden. Leave the affected part
        of the point unrealized instead, so its checkbox becomes `[/]`
        resp. stays `[ ]`, and append an open point to <open-points/>
        naming the withheld operation and its point, with the hint that
        `--unsecure` permits it.
        </if>
        <else>
        The user explicitly permitted the irreversible, destructive,
        security-sensitive, and outside side-effecting operations demanded
        by the plan, so perform them as stated, while every *file*
        modification still stays confined to <work-dir/>. The sole
        exception is a <task-changeset/> of `attachment:draft` or a
        <candidate/> of `true`, as a draft is a reviewable dry-run only
        and a candidate may still lose: withhold the operations exactly as
        without `--unsecure`, but name them in the open points *without*
        the hint that `--unsecure` permits them.
        </else>

        You *MUST* *skip* every bullet-point of <task-content/> in
        checkbox state `[-]` (cancelled) or `[>]` (deferred): neither
        realize its <text/> in the change set nor perform its check, and
        do *not* count it against the completeness of the change set.
        Its <text/> stays *context only*, e.g. to understand the other
        bullet-points.

        <if condition="step 3.2 above ignored an undelivered implementation draft">
        The draft run may have resolved the `[x]` and `[/]` bullet-points
        in the ignored draft only, so you *MUST* first reset the checkbox
        of every such bullet-point of <task-content/> to `[ ]`, so this
        run realizes them from scratch, too.
        </if>

        <if condition="<candidate/> is equal `true`">
        A candidate starts afresh at <source-commit/> and competes with
        others, so you *MUST* first reset the checkbox of every
        bullet-point of <task-content/> in the state `[x]` or `[/]` to
        `[ ]` *in memory only* (*never* persisting it), so this run
        realizes the *entire* plan. You *MUST* *NOT* look at the other
        `candidate-<n/>` attachments, as the candidates have to stay
        *independent* of each other.
        </if>

        You *MUST* also *skip* every bullet-point of <task-content/> in
        checkbox state `[x]` (done), as it was already fully resolved by
        a previous run: neither realize its <text/> again nor perform its
        check again, but *do* count it as *complete* for the change set.
        Its <text/> stays *context only*, too.

        You *MUST* treat every bullet-point of <task-content/> in
        checkbox state `[?]` (question) exactly like one in state `[ ]`
        (todo), i.e., as a *regular* todo, as its grilling question just
        stayed unanswered: realize its <text/> or perform its check.

        You *MUST* *re-examine* every bullet-point of <task-content/> in
        checkbox state `[/]` (incomplete), as a previous run resolved it
        only *partially*: check which parts of its <text/> are not yet
        realized or verified by the artifacts, and then realize or check
        *only* these remaining parts.

        <if condition="<task-content/> does NOT contain a `##  VERIFICATION (WHEN)` section heading">
        The task plan deliberately *omits* the `##  VERIFICATION (WHEN)`
        section, so skip the entire verification phase after modifying
        the source files: run no build, test, linter, or type-checker,
        do not execute the modified program, and do not otherwise verify
        the change set.
        </if>

    3.  <if condition="<getopt-option-review/> is equal `true`">
        <expand name="review-run"/>
        </if>

    4.  Store the change set according to <changeset-type/>:

        -   `worktree`: Leave the change set *uncommitted* in
            <work-dir/>. Do not output anything.

        -   `branch`: <expand name="branch-store"/>

        -   `attachment`: Stage the *cumulative* change set by running
            the command `git -C "<work-dir/>" add --all` (taken exactly
            as given). It is stored in sub-step 6 below. Do not output
            anything.

    5.  Update the checkboxes of the body bullet-points of <task-content/>
        as follows, changing *nothing else* of a bullet-point:

        -   Set the checkbox of every `DOM`, `IFC`, `ARC`, and `IMP`
            bullet-point to `[x]` whose <text/> was *fully* realized by
            the change set, and to `[/]` whose <text/> was realized only
            *partially*. Leave the checkbox of every other bullet-point
            *untouched*.

        -   Set the checkbox of every `REG` and `CON` bullet-point to `[x]`
            whose check was actually performed *and* succeeded, and to
            `[/]` whose check was performed but succeeded only *partially*.
            Leave the checkbox of every other bullet-point *untouched* --
            hence *all* of them for a plan whose `##  VERIFICATION (WHEN)`
            section is deliberately omitted.

        -   The rules above apply to bullet-points in the states `[ ]`,
            `[?]`, and `[/]` alike, so a `[?]` bullet-point which was
            not resolved at all stays `[?]`, and a re-examined `[/]`
            bullet-point becomes `[x]` once its remaining parts were
            resolved, or otherwise stays `[/]`.

        -   Leave the checkbox of every skipped `[x]` bullet-point
            *untouched*, as it was already resolved by a previous run.

        -   Leave the checkbox of every skipped `[-]` and `[>]`
            bullet-point *untouched*, as only the user resolves its
            cancelled or deferred state.

        <if condition="<candidate/> is equal `true`">
        These changes serve the judgement of the completeness of the
        change set *in memory only*: set <candidate-partial/> to `, partial`
        if the change set was not applied *completely* and *successfully*
        (in the sense of sub-step 6.3 below), or to empty otherwise.
        </if>

    6.  Persist the results *without* sending the complete plan, as
        the tools below change the *stored* plan in place, so changes
        made meanwhile (like an `Effort:` key set by the `estimator`
        agent or the `ase-task-estimate` skill, which the checkbox
        changes keep valid) and all other attachment blocks survive.
        These tools are the *only* permitted ways to persist the plan --
        *NEVER* write the plan file via `Write`/`Edit` or by executing a
        shell command. Do not output anything in this sub-step.

        1.  <if condition="<candidate/> is not `true` and step 4.2 or step 5 changed at least one checkbox">
            Call the `ase_task_edit(id: "<ase-task-id/>", edits: [ { old:
            "<old/>", new: "<new/>" }, ... ])` tool of the `ase` MCP
            server with one pair per changed bullet-point: <old/> is its
            leading `-   [<box/>] <type/>: **<summary/>**` part exactly as
            in the loaded <task-content/>, extended by its following text
            only if needed to make it unique there, and <new/> is <old/>
            with the changed checkbox. The tool refreshes the `Modified:`
            key itself. If it refuses the edit because an <old/> does not
            occur exactly once (as the bullet-point was changed
            meanwhile), reload the plan via the `ase_task_load(id:
            "<ase-task-id/>")` tool, derive the pairs again from the
            reloaded plan (dropping those of bullet-points which no longer
            exist), and call the tool *once* more. If it is refused again,
            append the open point naming the checkbox changes which could
            not be persisted to <open-points/>.
            </if>

        2.  <if condition="<changeset-type/> is `attachment`">
            <expand name="attachment-store"/>
            </if>

        3.  <if condition="<candidate/> is not `true`, <getopt-option-stateless/> is not equal `true`, and <ase-project-task-lifecycle/> is `team` or `enterprise`">
            Call the `ase_task_status(id: "<ase-task-id/>", status:
            "<status/>")` tool of the `ase` MCP server, with <status/>
            being `IMPLEMENTED` if the change set was applied
            *completely* and *successfully* (with the skipped `[-]` and
            `[>]` bullet-points not counting, and the skipped `[x]`
            bullet-points counting as complete), or `STALLED` otherwise.
            </if>
            <else>
            Leave the `Status:` key *untouched* -- especially for the
            `solo` model, whose task is closed by `ase-task-integrate`
            only, under `--stateless`, and for a candidate.
            </else>

    7.  <if condition="<candidate/> is not `true`">
        Only output the following <template/>:

        <template>
        ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ⇢ changeset: **<task-changeset/>**, ▶ status: **plan implemented**
        </template>
        </if>
        <elseif condition="the candidate was stored as an attachment successfully in sub-step 6.2">
        Only output the following <template/> *exactly* as given, as a
        headless run is judged by it:

        <template>
        ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ⇢ changeset: **<task-changeset/>**, ▶ status: **candidate stored**
        </template>
        </elseif>
        <else>
        Only output the following <template/>:

        <template>
        ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ ERROR: candidate **<changeset-name/>** could not be stored
        </template>
        </else>

    8.  Close the implementation with the summary of what this run left
        open and what it decided on its own. Both the box and the table
        are written in the conversation language and the active persona
        style, list *one entry per line* resp. *row*, and are *omitted
        entirely* when they carry no content -- a run which implemented
        every point and took no decision of its own outputs neither.

        <if condition="<open-points/> is not empty">
        Output everything which now waits for the *user* with the
        following <template/>:

        <template>
        <ase-tpl-boxed title="OPEN POINTS">
        ○   <open-point/>
        </ase-tpl-boxed>
        </template>
        </if>

        The run decided open questions *on the user's behalf*, so they
        *MUST* be able to revisit or overrule each of them. Report the
        collected decisions directly below:

        <expand name="decision-report"
            arg1="◉ task: **<ase-task-id/>**"></expand>

    9.  Give the closing hint by expanding the following (which,
        depending on the configured <ase-guidance-level/>, may expand
        into nothing and hence emit no output at all):

        <if condition="<changeset-type/> is `worktree` and <context-label/> is not `.`">
        <ase-tpl-hint level="minimal">
        The change set is uncommitted in `<context-label/>` -- review it there, then use `/ase-task-integrate` to deliver it.
        </ase-tpl-hint>
        </if>
        <elseif condition="<changeset-type/> is `branch` and <work-removed/> is `true`">
        <ase-tpl-hint level="minimal">
        The change set is committed on branch `<changeset-name/>` -- review it via `git diff <source-commit/>...<changeset-name/>`, then use `/ase-task-integrate` to deliver it.
        </ase-tpl-hint>
        </elseif>
        <elseif condition="<changeset-type/> is `branch`">
        <ase-tpl-hint level="minimal">
        The change set is committed on branch `<changeset-name/>` in `<work-label/>` -- review it there, then use `/ase-task-integrate` to deliver it.
        </ase-tpl-hint>
        </elseif>
        <elseif condition="<task-changeset/> is `attachment:draft`">
        <ase-tpl-hint level="minimal">
        The change set is attached to the plan as its implementation draft only -- review it via `/ase-task-view --full`, then use `/ase-task-integrate --draft` to deliver it.
        </ase-tpl-hint>
        </elseif>
        <elseif condition="<candidate/> is equal `true`">
        <ase-tpl-hint level="minimal">
        The change set is attached to the plan as a candidate only -- create further ones via `/ase-task-implement --candidate <n>`, then use `/ase-task-compete` to select the best one.
        </ase-tpl-hint>
        </elseif>
        <elseif condition="<changeset-type/> is `attachment`">
        <ase-tpl-hint level="minimal">
        The change set is attached to the plan only -- review it via `/ase-task-view --full`, then use `/ase-task-integrate --changeset <task-changeset/>` to deliver it.
        </ase-tpl-hint>
        </elseif>

5.  **Decide Next Step:**

    1.  *Determine next step*:

        <if condition="<getopt-option-next/> is equal `none`">
        <expand name="meta-load"
            arg1="`meta/ase-common-task-next.md` and `meta/ase-dialog.md`"></expand>
        </if>
        <else>
        <expand name="meta-load"
            arg1="`meta/ase-common-task-next.md`"></expand>
        </else>

        <expand name="task-next-select"
            arg1="ase-task-implement"
            arg2="DONE|EDIT|INTEGRATE|DELETE">
            Next Step: How would you like to proceed with the plan?
            DONE: Stop processing and PRESERVE task plan.
            EDIT: Hand processing off to editing.
            INTEGRATE: Hand processing off to integration.
            DELETE: Stop processing and DELETE the task plan.
        </expand>

    2.  Set <outcome/> to `plan implemented` if <candidate/> is not
        `true`, to `candidate stored` if the candidate was stored
        successfully in step 4.6, and to `candidate not stored`
        otherwise. Check the tool <result/> and dispatch accordingly:

        -   If <result/> is `DONE` or `CANCEL`:
            Only output the following <template/>, directly followed by
            the hint, and then *STOP*.

            <template>
            ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ status: **<outcome/> -- done**
            </template>

            Set <prove-args></prove-args> (empty). If
            <getopt-option-worktree/> is not empty, append
            ` --worktree <getopt-option-worktree/>`, if
            <getopt-option-source/> is not empty and <changeset-type/>
            is `branch`, append ` --source <getopt-option-source/>`, and
            if <getopt-option-draft/> is `true`, append ` --draft`, else
            if <getopt-option-changeset/> is not empty, append
            ` --changeset <getopt-option-changeset/>`, so the proof
            targets the very change set just created. Give the following
            hint only if the `VERIFICATION (WHEN)` section of the plan has
            a `REG` or `CON` bullet-point in a state other than `[-]` and
            `[>]`, as the proof otherwise has nothing to prove, and
            <source-commit/> is not empty, as the proof needs a commit:

            <ase-tpl-hint level="normal">
            Use `/ase-task-prove<prove-args/>` to obtain evidence that the implementation satisfies the `REG` and `CON` claims of the plan, as a green test run alone is not evidence.
            </ase-tpl-hint>

        -   If <result/> is `EDIT`:
            <expand name="task-next-handoff" arg1="ase-task-edit"
                arg2="<outcome/> -- hand-off to edit"></expand>

        -   If <result/> is `INTEGRATE`:
            Set <handoff-args></handoff-args> (empty). If
            <getopt-option-worktree/> is not empty, append
            ` --worktree <getopt-option-worktree/>`; if
            <getopt-option-changeset/> is not empty, append
            ` --changeset <getopt-option-changeset/>`; if
            <getopt-option-source/> is not empty and the `Target:`
            frontmatter key of <task-content/> (or, if absent, the
            configured default <ase-project-task-default-target/>) is `source`,
            append ` --target <getopt-option-source/>`; and if
            <getopt-option-stateless/> is `true`, append ` --stateless`
            to <handoff-args/>, so the integration delivers the very
            change set just created into the very source it is based on.

            <expand name="task-next-handoff" arg1="ase-task-integrate"
                arg2="<outcome/> -- hand-off to integration"
                arg3="<handoff-args/>"></expand>

        -   If <result/> is `DELETE`:
            Set <args></args> (empty). Do *not* forward any remaining
            `--next` list tokens, because the `ase:ase-task-delete`
            skill accepts only an optional `[<id>]` argument and no
            `--next` option; remaining tokens are intentionally discarded.
            Only output the following <template/> and then call the
            tool `Skill(skill: "ase:ase-task-delete", args: "<args/>")`
            to invoke the `ase:ase-task-delete` skill in order to
            *delete* the updated plan. Immediately stop processing the
            current skill once the `Skill` tool was used.

            <template>
            ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ status: **<outcome/> -- hand-off to delete task**
            </template>

