---
name: ase-spec-edit
argument-hint: "[--help|-h] [--approach|-A] [--approach-auto] [--grill|-g] [--grill-auto|-a] [--grill-rounds|-r <n>] [--grill-until|-u MUST|SHOULD|MAY] [--grill-perspective|-p <perspective>] [--ground|-G] [--verify|-v light|none|full] [--worktree|-w <name>[:<branch>]] [--loop|-l] [<query>]"
description: >
    Edit Specification: Use when the user wants to "edit" the
    SpecBook-based specification (SPEC) in one shot from a query, with
    optional grilling, SpecBook validation, looping, and Git worktree
    isolation.
user-invocable: true
disable-model-invocation: false
effort: xhigh
---

@${CLAUDE_SKILL_DIR}/../../meta/ase-control.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-skill.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-skill-hint.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-skill-boxing.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-skill-boxed.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-dialog.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-getopt.md

<purpose name="ase-spec-edit">
Edit Specification
</purpose>

<expand name="getopt"
    arg1="ase-spec-edit"
    arg2="--approach|-A --approach-auto --grill|-g --grill-auto|-a --grill-rounds|-r=1 --grill-until|-u=(MUST|SHOULD|MAY) --grill-perspective|-p= --ground|-G --verify|-v=(light|none|full) --worktree|-w= --loop|-l">
    $ARGUMENTS
</expand>

<objective>
*Edit* the specification directly from a query -- creating, revising, or
pruning its statements in one shot -- through the states *querying*,
*discovering*, *grilling*, *implementing*, and *verifying*.
</objective>

@${CLAUDE_SKILL_DIR}/../../meta/ase-format-meta.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-format-spec.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-tenets.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-tenets-specifying.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-common-decision.md

Procedure
---------

This skill is *plan-less*: it *never* composes or persists a task plan
and *MUST* *NOT* call `ase_task_save(...)`. Instead, it applies the
requested edit *in place*, so the *implementing* state *requires* `Edit`
and `Write` to modify the affected artifacts. Every modification *MUST*
stay restricted to the `SPEC` artifacts the edit actually demands -- the
kinds `CODE`, `DOCS`, `TASK`, `INFR`, and `OTHR` are *never* touched,
except for an entry in an already existing `CHANGELOG.md` file.

<define name="meta-load">

The definitions needed only by certain options are loaded *on demand*:
unless already done earlier in the current skill run, use the `Read`
tool to read the files <arg1/>, each with its file path formed by
joining <ase-plugin-root/> and the file name with exactly *one* `/`
separator, and honor their rules and definitions in the following.
Do not output anything.

</define>

<define name="todo-box">

On finishing the state `<arg1/>`, only output the following <template/>,
which shows the established <todo-what/> and <todo-how/>, where a still
empty <todo-what/> or <todo-how/> renders as `(none)`:

<template>
<ase-tpl-head title="EDIT TODO" subtitle="<arg1/>"/>

**WHAT**: <todo-what/>

**HOW**:  <todo-how/>

<ase-tpl-foot title="EDIT TODO" subtitle="<arg1/>"/>
</template>

</define>

1.  **Initialize:**

    1.  Set <query><getopt-arguments/></query> (with any leading and
        trailing whitespace stripped), set <todo-what></todo-what> and
        <todo-how></todo-how> (both empty), and set
        <worktree-dir></worktree-dir> (empty). If
        <getopt-option-grill-auto/> is `true`, set
        <getopt-option-grill>true</getopt-option-grill>, as
        `--grill-auto` implies `--grill`. If
        <getopt-option-approach-auto/> is `true`, set
        <getopt-option-approach>true</getopt-option-approach>, as
        `--approach-auto` implies `--approach`. Do not output anything.

    2.  If <getopt-option-grill-rounds/> is not a positive integer,
        only output the following <template/> and then immediately
        *STOP* processing the entire current skill:

        <template>
        ⧉ **ASE**: ✪ skill: **ase-spec-edit**, ▶ ERROR: invalid `--grill-rounds` value: **<getopt-option-grill-rounds/>**
        </template>

    3.  <if condition="<getopt-option-worktree/> is not empty">

        <expand name="meta-load"
            arg1="`meta/ase-control-worktree.md` and `meta/ase-common-changeset.md`"></expand>

        Resolve a potentially misparsed former boolean `--worktree`
        option:

        <expand name="changeset-ambiguity"
            arg1="✪ skill: **ase-spec-edit**"></expand>

        </if>

    4.  Start collecting the decisions taken on your own during the
        *entire* skill run, i.e. across all `--loop` iterations:

        <expand name="decision-collect" arg1="the query"></expand>

2.  **Iterate:**

    Perform the states (1) *querying*, (2) *discovering*, (3) *grilling*,
    (4) *implementing*, and (5) *verifying* below as one *iteration*.
    Without `--loop` perform exactly *one* iteration. Under `--loop`
    *repeat* the iteration until the *querying* state receives a
    `STOP SKILL` result. The collected decisions are reported *once*,
    when the skill ends: right *before* the final status line of a
    skill-stopping result in the *querying* or *grilling* state, or in
    the *Loop or Finish* item below. Do not output anything in this item.

3.  **State: querying:**

    1.  <if condition="<query/> is empty">

        1.  In the following, you *MUST* *NOT* use your built-in
            <user-dialog-tool/> tool! Instead, you *MUST* just show a
            custom dialog according to the expanded `custom-dialog`
            definition. You *MUST* closely follow this definition. Its
            only answer option is the fixed `STOP SKILL`, so the user
            normally answers with the edit query in *one* free-text
            reply:

            <expand name="custom-dialog" arg1="--other">
                Edit Query: What is your edit query?
                STOP SKILL: stop the entire skill immediately
            </expand>

        2.  If <result/> is `STOP SKILL` or `CANCEL`, first report the
            decisions of the previous `--loop` iterations:

            <expand name="decision-report"
                arg1="✪ skill: **ase-spec-edit**"></expand>

            Then only output the following <template/> and then
            immediately *STOP* processing the entire current skill:

            <template>
            ⧉ **ASE**: ✪ skill: **ase-spec-edit**, ▶ status: **editing finished**
            </template>

            Otherwise, strip any leading `OTHER: ` prefix from
            <result/> and set <query/> to the remainder.

        </if>

    2.  Convert the <query/> *fresh* into <todo-what/> -- the
        domain-specific, non-implementation-detail information -- and
        <todo-how/> -- the remaining information -- discarding all
        <todo-what/>/<todo-how/> content of any previous iteration.
        Without `--grill` or `--approach` you *MUST* *NOT* ask any
        clarifying questions and during later implementation just
        interpret the query best-effort. Do not output anything.

    3.  Expand the following:

        <expand name="todo-box" arg1="current state (after querying)"></expand>

    4.  Set <query></query> (clear the query, so every further `--loop`
        iteration asks for a fresh one). Do not output anything.

4.  **State: discovering:**

    1.  <if condition="<getopt-option-worktree/> is not empty and <worktree-dir/> is empty">

        One *single* worktree serves the whole skill run: it is
        prepared *once* before the first discovery, so discovering,
        grilling, and implementing all operate on the *same* tree, and
        all further `--loop` iterations land in it, too.

        <expand name="changeset-context"
            arg1="<getopt-option-worktree/>"
            arg2="✪ skill: **ase-spec-edit**"
            arg3="true"
            arg4="true"></expand>

        Set <worktree-dir><context-dir/></worktree-dir>. Do not output
        anything.

        </if>

    2.  <if condition="<worktree-dir/> is not empty">
        <expand name="changeset-land" arg1="<worktree-dir/>"></expand>
        </if>

    3.  Resolve the `SPEC` artifacts to their project-relative file
        list. Do not output anything.

        <if condition="<worktree-dir/> is not empty">
        Run the command `ase artifact list --kind spec` *once* with
        <worktree-dir/> as its working directory and parse its
        `- <file/>` output lines into the file list -- the
        `ase_artifact_list` tool always resolves against the *project*
        working copy and hence *MUST* *NOT* be used here.
        </if>
        <else>
        Call the `ase_artifact_list(kind: [ "spec" ])` tool of the `ase`
        MCP server *once* and read the returned `artifacts` array of
        `{ kind, files }` objects into the file list.
        </else>

    4.  Read the **SpecBook SCHEMA Model** of the project (resolved as
        described in `ase-format-spec.md`) to learn the allowed object
        kinds, properties, nestings, and value constraints. Do not
        output anything.

    5.  Read all resolved `SPEC` artifacts which are related to
        <todo-what/> and <todo-how/>, and check the structure of the
        existing specification -- its artifacts, object kinds, ids,
        properties, descriptions, and `[[xxx]]` references -- to
        understand the overall models and their relationships. Do not
        output anything.

    6.  <if condition="<getopt-option-ground/> is equal `true`">

        <expand name="meta-load"
            arg1="`meta/ase-control-subagent.md` and `meta/ase-common-ground.md`"></expand>

        Ground the edit, where <dimensions/> is `WHAT HOW WHEN` if
        <getopt-option-verify/> is not equal `none`, or `WHAT HOW`
        otherwise, as under `--verify none` no verification takes
        place:

        <expand name="ground"
            arg1="the edit query in <todo-what/> and <todo-how/>"
            arg2="<worktree-dir/>"
            arg3="<dimensions/>"></expand>

        </if>

5.  **State: grilling:**

    Enter this state only if <getopt-option-grill/> or
    <getopt-option-approach/> is equal `true`; otherwise silently *skip*
    the entire state. Do not output anything about the skipping.

    1.  Load the grilling definitions, plus the approach definitions
        only if <getopt-option-approach/> is equal `true`:

        <expand name="meta-load"
            arg1="`meta/ase-common-grill.md` (and `meta/ase-common-approach.md`)"></expand>

        Understand what "grilling" is about:

        <expand name="grill-understanding"
            arg1="the edit query in <todo-what/> and <todo-how/>"
            arg2="<getopt-option-grill-perspective/>"
            arg3="<getopt-option-ground/>"></expand>

    2.  <if condition="<getopt-option-approach/> is equal `true`">

        Perform the *approach round* -- the grilling *round 0* before
        the regular rounds -- based on <todo-what/> and <todo-how/> plus
        the information gathered in the *discovering* state. Set
        <round-id/> to `GRILLING ROUND 0/<getopt-option-grill-rounds/>`
        if <getopt-option-grill/> is equal `true`, or to `GRILLING`
        otherwise. Set <approach-auto-option/> to `true` if
        <getopt-option-approach-auto/> or <getopt-option-grill-auto/> is
        equal `true`, or to `false` otherwise. Do not output anything.

        <expand name="approach-select"
            arg1="specification"
            arg2="✪ skill: **ase-spec-edit**"
            arg3="<approach-auto-option/>"
            arg4="file paths, artifact ids, object kinds, object ids, property keys, references, and literal values"
            arg5="the specification"></expand>

        If <approach-result/> is `STOP`, first report the collected
        decisions:

        <expand name="decision-report"
            arg1="✪ skill: **ase-spec-edit**"></expand>

        Then only output the following <template/> and then immediately
        *STOP* processing the entire current skill:

        <template>
        ⧉ **ASE**: ✪ skill: **ase-spec-edit**, ▶ status: **editing stopped**
        </template>

        Otherwise, merge <chosen-approach/> *exclusively* into <todo-how/>,
        where the chosen approach overrides any conflicting
        implementation detail, and expand the following:

        <expand name="todo-box" arg1="current state (after approaching)"></expand>

        If <approach-result/> is `SKIP`, skip all regular rounds below
        and continue with the *implementing* state.

        </if>

    3.  <if condition="<getopt-option-grill/> is equal `true`">

        Perform *at most* <getopt-option-grill-rounds/> grilling
        *rounds*, numbered <m/> (1-<getopt-option-grill-rounds/>) --
        the round count is a *maximum* only, as every round can
        *stop* the grilling *early* in its item 2 below.

        Set <grill-auto/> to <getopt-option-grill-auto/>, so a dialog
        answer `AUTO GRILLING` (see item 3 below) switches only the
        rounds of the *current* grilling to automatic answering, and
        every further `--loop` iteration starts from the option again.
        Do not output anything.

        For each round:

        1.  INITIALIZE TODO:

            Explicitly start *from scratch* from *only* the current
            <todo-what/> and <todo-how/> and *forget* all information
            gathered in previous rounds -- except the grounding facts
            <ground-facts/>. Set <round-id/> to
            `GRILLING ROUND <m/>/<getopt-option-grill-rounds/>` if
            <getopt-option-grill-rounds/> is greater than 1 or
            <getopt-option-approach/> is equal `true`, or to `GRILLING`
            otherwise (a single round without an approach round needs
            no round numbering). Do not output anything.

        2.  DETERMINE QUESTIONS:

            <expand name="grill-questions"
                arg1="<getopt-option-grill-until/>"
                arg2="✪ skill: **ase-spec-edit**"
                arg3="file paths, artifact ids, object kinds, object ids, property keys, references, and literal values"
                arg4="the specification"
                arg5="">
                <if condition="<getopt-option-verify/> is equal `none`">
                Raise *no* questions at all of focus area `REGRESSION`
                or `CONFIRMATION`, as under `--verify none` no
                verification takes place which could honor their
                decisions.
                </if>
                <else>
                Raise *no* questions at all of focus area
                `CONFIRMATION`, as under `--verify light` and `full`
                only the SpecBook validation and no change-specific
                checks take place which could honor their decisions.
                </else></expand>

            If <grill-stop/> is `true`, skip the remaining items of
            this round and all remaining rounds, and continue with
            the *implementing* state.

        3.  INTERACTIVE DIALOG:

            <if condition="<grill-auto/> is equal `true`">
            Answer the questions without any dialog:

            <expand name="grill-auto"
                arg1="✪ skill: **ase-spec-edit**"></expand>

            Treat <result/> as the combined free-text answers to all
            questions of the round and continue with item 4 below.
            </if>
            <else>
            In the following, you *MUST* *NOT* use your built-in
            <user-dialog-tool/> tool! Instead, you *MUST* just show a
            custom dialog according to the expanded `custom-dialog`
            definition. You *MUST* closely follow this definition. The
            dialog below carries the three fixed answer options
            `AUTO GRILLING`, `SKIP GRILLING`, and `STOP SKILL`,
            dispatched as follows:

            -   If a <result/> is `AUTO GRILLING`, set
                <grill-auto>true</grill-auto>, so all remaining rounds
                are answered without any dialog, too, and answer the
                questions of this round like under `--grill-auto`:

                <expand name="grill-auto"
                    arg1="✪ skill: **ase-spec-edit**"></expand>

                Treat <result/> as the combined free-text answers to all
                questions of the round and continue with item 4 below.

            -   If a <result/> is `SKIP GRILLING` or `CANCEL`, ask no
                further questions, continue with item 4 below (merging
                the answers gathered so far), and after item 5 skip all
                remaining rounds and continue with the *implementing*
                state.

            -   If a <result/> is `STOP SKILL`, first report the
                collected decisions:

                <expand name="decision-report"
                    arg1="✪ skill: **ase-spec-edit**"></expand>

                Then only output the following <template/> and then
                immediately *STOP* processing the entire current skill:

                <template>
                ⧉ **ASE**: ✪ skill: **ase-spec-edit**, ▶ status: **editing stopped**
                </template>

            Show a custom dialog. Its only answer options are the
            three fixed ones, so the user normally answers all aspects
            in *one* free-text reply:

            <expand name="custom-dialog" arg1="--other">
                <round-id/>: What is your (combined) answer to all (or a subset) of the above questions? (keywords or `nX` short responses are sufficient)
                AUTO GRILLING: auto-choose the recommended answers of this and all remaining rounds
                SKIP GRILLING: skip all remaining grilling and continue with the implementation
                STOP SKILL: stop the entire skill immediately
            </expand>

            Dispatch `AUTO GRILLING`, `SKIP GRILLING`, `STOP SKILL`,
            and `CANCEL` as defined above. Otherwise, strip any leading
            `OTHER: ` prefix from <result/> and treat the remainder as
            the combined free-text answers to all questions of the
            round.
            </else>

        4.  MERGE ANSWERS INTO TODO:

            Merge all gathered answers in <result/> of the round -- the
            combined reply -- *exclusively* back into <todo-what/> and
            <todo-how/>. Do not output anything.

            <expand name="grill-short-responses"></expand>

        5.  SHOW UPDATED TODO:

            Set <round-suffix/> to
            ` round <m/>/<getopt-option-grill-rounds/>` if
            <getopt-option-grill-rounds/> is greater than 1 or
            <getopt-option-approach/> is equal `true`, or to empty
            otherwise, and expand the following -- this intentionally
            closes *every* round, so the intermediate
            <todo-what/>/<todo-how/> states stay visible:

            <expand name="todo-box" arg1="current state (after grilling<round-suffix/>)"></expand>

        </if>

6.  **State: implementing:**

    1.  You *MUST* first forget all previous internalized tenets and
        then freshly internalize and strictly honor the **GENERIC
        TENETS** and the **SPECIFYING TENETS** of the **ASE Tenets** in
        the following creation and updating of specification content. Do
        not output anything.

    2.  Call the `ase_timestamp(format: "yyyy-LL-dd HH:mm")` tool of the
        `ase` MCP server *once* to find out the current time and store
        it in <timestamp-modified/>. Do not output anything.

    3.  Apply the edit by modifying the affected `SPEC` *artifacts* with
        a corresponding, complete *change set*, honoring *only*
        <todo-what/> and <todo-how/> plus the information gathered in
        the *discovering* state.

        The change set *MUST* keep every touched artifact conformant to
        the `SPEC` format contract (`ase-format-spec.md`): the
        `Created:`/`Modified:` frontmatter block, the heading levels,
        the Complex/Concise/Grouped format variants, the schema-allowed
        object kinds, nestings, and property keys, the object ids and
        `{{<id/>}}` anchors, the `, BECAUSE ` rationale split, and the
        `[[xxx]]` references.

        *Generate* a `SPEC` artifact which does not yet exist but is
        warranted by the edit, using <timestamp-modified/> for both its
        `Created:` and `Modified:` timestamps. Whenever an *existing*
        artifact is changed and carries a `Modified:
        <timestamp-modified-old/>` line, replace this with `Modified:
        <timestamp-modified/>`.

        Also, if a `CHANGELOG.md` file exists, make an appropriate entry
        there, too: for this, unless already done earlier in the current
        skill run, use the `Read` tool to read the file
        `meta/ase-format-changelog.md`, with its file path formed by
        joining <ase-plugin-root/> and the file name with exactly *one*
        `/` separator, and write the entry in the format detected by its
        *Format Detection* rules and according to its *Entry Quality*
        rules.

        <if condition="<worktree-dir/> is not empty">
        <expand name="changeset-land" arg1="<worktree-dir/>"></expand>
        </if>

    4.  Determine the evidence of the change set: if no file was edited,
        set <files>0</files>. Otherwise, run the command
        `git status --porcelain -- <paths/>`, where <paths/> are the
        quoted paths of all files edited in item 3 above
        <if condition="<worktree-dir/> is not empty">
        , with <worktree-dir/> as its working directory
        </if>, and set <files/> to the number of its output lines, or to
        empty if the command fails (no Git working copy). Do not output
        anything.

    5.  Output only the following <template/>. You *MUST* *NOT* output a
        change summary, a list of modified artifacts, a rationale, or a
        unified diff of the changes -- *independent* of
        <ase-project-boxing/>, whose exposure rules are explicitly
        *overridden* here:

        <if condition="<files/> is `0`">
        <template>
        ⧉ **ASE**: ✪ skill: **ase-spec-edit**, ▶ status: **no changes**
        </template>
        </if>
        <elseif condition="<files/> is empty">
        <template>
        ⧉ **ASE**: ✪ skill: **ase-spec-edit**, ▶ status: **changes applied**
        </template>
        </elseif>
        <else>
        <template>
        ⧉ **ASE**: ✪ skill: **ase-spec-edit**, ✎ files: **<files/>**, ▶ status: **changes applied**
        </template>
        </else>

7.  **State: verifying:**

    Enter this state only if <getopt-option-verify/> is equal `light` or
    `full` (both perform the same validation). Otherwise (`none`) you
    *MUST* *strictly skip* the entire state and *any* verification: do
    *NOT* validate the specification at all and do *NOT* run any build,
    tests, linter, or type-checker.

    1.  Validate the specification and capture its <diagnostics/> array
        of `{ file, line, column, severity, message }` objects:

        <if condition="<worktree-dir/> is not empty">
        Run the command `ase spec lint` with <worktree-dir/> as its
        working directory and parse its logged
        `lint: specbook: <file/>:<line/>:<column/>: <message/>` lines
        (on standard error) into <diagnostics/> -- the
        `ase_specbook_lint` tool always validates the *project* working
        copy and hence *MUST* *NOT* be used here.
        </if>
        <else>
        Call the `ase_specbook_lint()` tool of the `ase` MCP server and
        read its returned `diagnostics` array into <diagnostics/>.
        </else>

    2.  If <diagnostics/> is not empty, fix the reported problems in the
        affected `SPEC` artifacts via the `Edit`/`Write` tools and
        re-validate as in item 7.1 -- for at most *ten* rounds in
        total.

    3.  <if condition="<diagnostics/> is not empty after the last round">

        Only output the following <template/>, listing one bullet line
        per remaining diagnostic:

        <template>
        ⧉ **ASE**: ✪ skill: **ase-spec-edit**, ▶ status: **verification failed**

        ⧉ **ASE**: **REMAINING DIAGNOSTICS**:

        -   `<file/>:<line/>:<column/>`: <message/>
        [...]
        </template>

        </if>
        <else>

        Only output the following <template/>:

        <template>
        ⧉ **ASE**: ✪ skill: **ase-spec-edit**, ▶ status: **verification passed**
        </template>

        </else>

8.  **Loop or Finish:**

    <if condition="<getopt-option-loop/> is equal `true`">
    Continue with the *next* iteration at the *querying* state
    (item 3 above). Do not output anything in this item.
    </if>
    <else>
    Report the collected decisions:

    <expand name="decision-report"
        arg1="✪ skill: **ase-spec-edit**"></expand>

    Finish the skill processing, but first give the closing hints by
    expanding the following (which, depending on the configured
    <ase-guidance-level/>, may each expand into nothing and hence emit
    no output at all):

    <ase-tpl-hint level="normal">
    Use `/ase-sync-reconcile -s SPEC` to propagate the specification changes into the remaining artifact kinds, and `/ase-sync-export` to re-materialize the derived export files.
    </ase-tpl-hint>

    <ase-tpl-hint level="verbose">
    Use `/ase-spec-edit --grill` to stress-test the query first, `--verify none` to skip the validation of the specification afterwards, and `--loop` to chain several edits.
    </ase-tpl-hint>
    </else>
