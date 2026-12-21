---
name: ase-sync-reconcile
argument-hint: "[--help|-h] [--bidirectional|-b] [--operation|-o <op>[,...]] [--dry|-d] [--target|-t <target>[,...]] [--source|-s <source>[,...]] [--grill|-g] [--grill-auto|-a] [--grill-rounds|-r <n>] [--grill-until|-u MUST|SHOULD|MAY] [--grill-perspective|-p <perspective>] [--ground|-G] [<hint>]"
description: >
    Reconcile one set of artifact kinds (the target) to reflect the
    current state of another set of artifact kinds (the source), while
    optionally honoring a filtering hint. Use when the user wants to
    "reconcile", "sync", "align", or "update" artifacts like SPEC,
    CODE, DOCS, TASK, INFR, or OTHR against each other.
user-invocable: true
disable-model-invocation: false
effort: xhigh
---

@${CLAUDE_SKILL_DIR}/../../meta/ase-control.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-skill.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-skill-hint.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-skill-tracking.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-skill-boxing.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-getopt.md

<purpose name="ase-sync-reconcile">
Reconcile Artifact Set to Artifact Set
</purpose>

<expand name="getopt"
    arg1="ase-sync-reconcile"
    arg2="--bidirectional|-b --operation|-o=(all|add|update|remove)... --dry|-d --target|-t=CODE,DOCS,INFR,OTHR --source|-s=AUTO --grill|-g --grill-auto|-a --grill-rounds|-r=1 --grill-until|-u=(MUST|SHOULD|MAY) --grill-perspective|-p= --ground|-G">
    $ARGUMENTS
</expand>

<objective>
*Reconcile* the *target* artifact kinds to *reflect* the *current
state* of the *source* artifact kinds, by reading the source
artifacts and aligning the target artifacts accordingly:
<hint><getopt-arguments/></hint>.
</objective>

@${CLAUDE_SKILL_DIR}/../../meta/ase-format-meta.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-format-spec.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-format-task.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-tenets.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-tenets-crafting.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-tenets-reconciliation.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-tenets-refactoring.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-tenets-specifying.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-common-decision.md

Procedure
---------

This skill raises *no* ad-hoc questions: wherever the **ASE Tenets**
demand to *surface* a gap or to *ask*, the open point is instead
resolved in STEP 3 below -- through a grilling dialog under `--grill`,
or best-effort on your own otherwise -- and every resolution taken on
your own is reported for review at the end.

<define name="meta-load">

The definitions needed only by certain options are loaded *on demand*:
unless already done earlier in the current skill run, use the `Read`
tool to read the files <arg1/>, each with its file path formed by
joining <ase-plugin-root/> and the file name with exactly *one* `/`
separator, and honor their rules and definitions in the following.
Do not output anything.

</define>

<flow>

1.  <step id="STEP 1: Determine Target and Source">

    1.  The recognized artifact kinds are the six tokens `TASK`,
        `SPEC`, `CODE`, `DOCS`, `INFR`, and `OTHR`. Parse
        <getopt-option-target/> as the comma-separated <target/> kind list and
        <getopt-option-source/> as the comma-separated <source/> kind list.
        Upper-case and trim every parsed kind token. Do not output
        anything.

    2.  <if condition="<target/> is empty">

        Only output the following <template/> and then immediately *STOP*
        processing the entire current skill:

        <template>
        ⧉ **ASE**: ✪ skill: **ase-sync-reconcile**, ▶ ERROR: empty target artifact list
        </template>

        </if>

    3.  <if condition="<source/> is equal 'AUTO'">

        Set <source/> to the six recognized kinds
        `TASK,SPEC,CODE,DOCS,INFR,OTHR` *minus* all kinds present
        in <target/>. Do not output anything.

        </if>

    4.  If any token in <target/> or <source/> is *not* one of the six
        recognized kinds, only output the following <template/> (with
        <kind/> set to the first offending token) and then immediately
        *STOP* processing the entire current skill:

        <template>
        ⧉ **ASE**: ✪ skill: **ase-sync-reconcile**, ▶ ERROR: unknown or unsupported artifact kind: **<kind/>**
        </template>

    5.  <if condition="<getopt-option-bidirectional/> is not 'true'">

        Remove from <source/> any kind that is also present in <target/>
        (a kind is never its own source).

        <if condition="<source/> is empty">

        Only output the following <template/> and then immediately *STOP*
        processing the entire current skill:

        <template>
        ⧉ **ASE**: ✪ skill: **ase-sync-reconcile**, ▶ ERROR: empty source -- nothing to update from
        </template>

        </if>

        </if>

    6.  Treat <getopt-option-operation/> as a comma-separated list of
        *operation tokens*. The getopt parser validates only the *first*
        token, so you *MUST* validate each remaining token yourself
        against the allowed set `all`, `add`, `update`, `remove`. If any
        token is *not* in this set, bind <token/> to that offending
        token, then only output the following <template/> and then
        immediately *STOP* processing the entire current skill:

        <template>
        ⧉ **ASE**: ✪ skill: **ase-sync-reconcile**, ▶ ERROR: invalid `--operation` token: **<token/>**
        </template>

        Set <operations/> to `add,update,remove` if `all` is in
        <getopt-option-operation/>, or to the given tokens otherwise.
        Do not output anything.

    7.  If <getopt-option-grill-auto/> is `true`, set
        <getopt-option-grill>true</getopt-option-grill>, as
        `--grill-auto` implies `--grill`. If
        <getopt-option-grill-rounds/> is not a positive integer, only
        output the following <template/> and then immediately *STOP*
        processing the entire current skill:

        <template>
        ⧉ **ASE**: ✪ skill: **ase-sync-reconcile**, ▶ ERROR: invalid `--grill-rounds` value: **<getopt-option-grill-rounds/>**
        </template>

    8.  Report the resolved target, source, and operations with the
        following <template/>:

        <template>
        ⧉ **ASE**: **TARGET**: <target/>
        ⧉ **ASE**: **SOURCE**: <source/>
        ⧉ **ASE**: **OPERATIONS**: <operations/>
        </template>

    9.  Start collecting the decisions taken on your own during the
        entire skill run, especially the best-effort resolutions of
        the open points in STEP 3:

        <expand name="decision-collect" arg1="the hint"></expand>

    </step>

2.  <step id="STEP 2: Resolve and Read Artifacts">

    1.  Do not output anything in this STEP 2, except for the warning
        of the grounding in item 5 below.

    2.  For all kinds in the union of <target/> and <source/> except
        `TASK` (if any), call the `ase_artifact_list(kind: [ ... ])`
        tool of the `ase` MCP server *once*, passing the lower-cased
        `kind` tokens, and read the returned `artifacts` array of
        `{ kind, files }` objects to obtain the project-relative file
        list per kind. The `TASK` kind is *not* resolvable via
        `ase_artifact_list` (task plans are managed by the `ase_task_*`
        tools), so resolve and read it via the `ase_task_id` and
        `ase_task_load` tools instead.

    3.  <if condition="<hint/> is not empty">

        Honor the filtering <hint/> to reduce the source and/or target
        artifacts and/or the aspects of those artifacts you should take
        into account.

        Every existing file which <hint/> names *explicitly* (by its
        path or file name) is included into the target resp. source
        artifacts, as <hint/> intends it, even if `ase_artifact_list`
        classified it into a kind outside <target/> resp. <source/>: the
        explicit naming overrides the classification. You *MUST* *NOT*
        report a conflict for such a mismatch, nor create a substitute
        file within the target kinds instead of updating the named file.

        </if>

    4.  Read all (optionally filtered) source and target artifacts
        previously resolved and build a precise understanding of the
        *current state* they represent.

    5.  <if condition="<getopt-option-ground/> is equal `true`">

        <expand name="meta-load"
            arg1="`meta/ase-control-subagent.md` and `meta/ase-common-ground.md`"></expand>

        Ground the reconciliation in the dimensions `WHAT HOW` only, as
        it performs no verification beyond the SpecBook validation of
        STEP 4:

        <expand name="ground"
            arg1="the reconciliation of the target kinds <target/> to the source kinds <source/> with the operations <operations/> and the hint <hint/>, based on the current state of the read artifacts"
            arg2=""
            arg3="WHAT HOW"></expand>

        </if>

    </step>

3.  <step id="STEP 3: Resolve Open Points">

    1.  Determine the *drift* between the read source and target
        artifacts, restricted to <operations/>, and derive from it the
        *open points* <open-points/>: every point where the source is
        silent, ambiguous, or contradictory on something the target
        needs, and every target content whose staleness cannot be
        decided -- i.e. the gaps the **RECONCILIATION TENETS** demand to
        surface. Give each open point its intended *resolution*, which
        is initially the most conservative one (see item 3 below). Do
        not output anything.

    2.  <if condition="<getopt-option-grill/> is equal `true`">

        Load the grilling and dialog definitions:

        <expand name="meta-load"
            arg1="`meta/ase-common-grill.md`, `meta/ase-dialog.md`, and `meta/ase-skill-boxed.md`"></expand>

        Understand what "grilling" is about:

        <expand name="grill-understanding"
            arg1="the open points <open-points/> of the reconciliation of <target/> to <source/>"
            arg2="<getopt-option-grill-perspective/>"
            arg3="<getopt-option-ground/>"></expand>

        Perform *at most* <getopt-option-grill-rounds/> grilling
        *rounds*, numbered <m/> (1-<getopt-option-grill-rounds/>) -- the
        round count is a *maximum* only, as every round can *stop* the
        grilling *early*. Set <grill-auto/> to
        <getopt-option-grill-auto/>. Do not output anything.

        For each round:

        1.  INITIALIZE: Explicitly start *from scratch* from *only* the
            current <open-points/> with their resolutions and *forget*
            all information gathered in previous rounds -- except the
            grounding facts <ground-facts/>. Set <round-id/> to
            `GRILLING ROUND <m/>/<getopt-option-grill-rounds/>` if
            <getopt-option-grill-rounds/> is greater than 1, or to
            `GRILLING` otherwise. Do not output anything.

        2.  DETERMINE QUESTIONS:

            <expand name="grill-questions"
                arg1="<getopt-option-grill-until/>"
                arg2="✪ skill: **ase-sync-reconcile**"
                arg3="file paths, artifact kinds, identifiers, symbols, section headings, options, configuration keys, and literal values"
                arg4="the source and target artifacts"
                arg5="">
                Raise questions *only* on the open points in
                <open-points/>, where the current resolution of an open
                point is its current decision state. Raise *no*
                questions at all of focus area `REGRESSION` or
                `CONFIRMATION`, as the reconciliation performs no
                verification which could honor their decisions.
                </expand>

            If <grill-stop/> is `true`, skip the remaining items of this
            round and all remaining rounds.

        3.  INTERACTIVE DIALOG:

            <if condition="<grill-auto/> is equal `true`">
            Answer the questions without any dialog:

            <expand name="grill-auto"
                arg1="✪ skill: **ase-sync-reconcile**"></expand>

            Treat <result/> as the combined free-text answers to all
            questions of the round and continue with item 4 below.
            </if>
            <else>
            Show the custom dialog of the expanded `custom-dialog`
            definition (not the built-in <user-dialog-tool/> tool). The
            dialog below carries the three fixed answer options
            `AUTO GRILLING`, `SKIP GRILLING`, and `STOP SKILL`,
            dispatched as follows:

            -   If a <result/> is `AUTO GRILLING`, set
                <grill-auto>true</grill-auto>, so all remaining rounds
                are answered without any dialog, too, and answer the
                questions of this round like under `--grill-auto`:

                <expand name="grill-auto"
                    arg1="✪ skill: **ase-sync-reconcile**"></expand>

                Treat <result/> as the combined free-text answers to all
                questions of the round and continue with item 4 below.

            -   If a <result/> is `SKIP GRILLING` or `CANCEL`, ask no
                further questions, continue with item 4 below (merging
                the answers gathered so far), and then skip all
                remaining rounds.

            -   If a <result/> is `STOP SKILL`, first report the
                collected decisions:

                <expand name="decision-report"
                    arg1="✪ skill: **ase-sync-reconcile**"></expand>

                Then only output the following <template/> and then
                immediately *STOP* processing the entire current skill:

                <template>
                ⧉ **ASE**: ✪ skill: **ase-sync-reconcile**, ▶ status: **reconciliation stopped**
                </template>

            Show a custom dialog. Its only answer options are the
            three fixed ones, so the user normally answers all aspects
            in *one* free-text reply:

            <expand name="custom-dialog" arg1="--other">
                <round-id/>: What is your (combined) answer to all (or a subset) of the above questions? (keywords or `nX` short responses are sufficient)
                AUTO GRILLING: auto-choose the recommended answers of this and all remaining rounds
                SKIP GRILLING: skip all remaining grilling and continue with the reconciliation
                STOP SKILL: stop the entire skill immediately
            </expand>

            Dispatch `AUTO GRILLING`, `SKIP GRILLING`, `STOP SKILL`,
            and `CANCEL` as defined above. Otherwise, strip any leading
            `OTHER: ` prefix from <result/> and treat the remainder as
            the combined free-text answers to all questions of the
            round.
            </else>

        4.  MERGE ANSWERS: Merge all gathered answers in <result/> of
            the round *exclusively* back into the resolutions of the
            open points in <open-points/>, and mark every open point
            answered this way as *decided*. Do not output anything.

            <expand name="grill-short-responses"></expand>

        </if>

    3.  Resolve every open point of <open-points/> *not* marked as
        *decided* -- all of them without `--grill`, and the unanswered
        or not asked ones under `--grill` -- *best-effort* on your own,
        without asking the user, by its most *conservative* and
        *reversible* resolution: keep target content whose staleness
        cannot be decided, and add nothing the source does not support.
        Collect each such resolution in <decisions/>, regardless of the
        *Relevant* condition of `decision-collect`, with the focus id of
        its focus area, as it is the surfaced gap the **RECONCILIATION
        TENETS** demand. Do not output anything.

    </step>

4.  <step id="STEP 4: Update Artifacts">

    1.  Internalize and honor the artifact-format conventions:

        -   the artifact-set meta information (`ase-format-meta.md`),
        -   the `SPEC` format, i.e. the SpecBook models and formats plus
            the SpecBook schema configuration of the project
            (`ase-format-spec.md`),
        -   the `TASK` format (`ase-format-task.md`).

        Whenever a target artifact belongs to one of these
        kinds, the update *MUST* keep it conformant to the
        corresponding format (headings, structure, identifiers,
        references, and the `Modified:` timestamp rule). The kinds
        `CODE`, `DOCS`, `INFR`, and `OTHR` have no dedicated format
        contract and are treated as free-form.

    2.  You *MUST* internalize and strictly honor the **GENERIC TENETS**,
        the **RECONCILIATION TENETS**, the **REFACTORING TENETS**, and
        the **CRAFTING TENETS** of the **ASE Tenets** when updating in
        the following, plus the **SPECIFYING TENETS** for every `SPEC`
        output artifact. Do not output anything.

    3.  Call the `ase_timestamp(format: "yyyy-LL-dd HH:mm")` tool of
        the `ase` MCP server *once* to find out the current time and store it in
        <timestamp-modified/>.

    4.  <if condition="<getopt-option-bidirectional/> is equal 'true'">

        *Bidirectionally update* the <target/> and <source/> artifacts
        so that they faithfully *reflect the current state* of each
        other.

        </if>
        <else>

        *Unidirectionally update* the <target/> artifact files so that
        they faithfully *reflect the current state* of the <source/>
        artifacts.

        </else>

        Keep changes as *surgical* as possible: change only what the
        input state actually requires, and do *not* rewrite unrelated
        parts of an output artifact.

        Realize every open point of <open-points/> exactly by its
        resolution from STEP 3, which already surfaced it: neither leave
        it open nor ask the user about it.

        Restrict the update to the *operations* in <operations/>, on
        the level of both the content *inside* an output artifact and
        whole output artifact *files*: `add` creates output content and
        files the input warrants but the output lacks, `update` changes
        existing output content the input contradicts, and `remove`
        deletes output content and files the input no longer supports.
        Whatever an *excluded* operation would have changed stays
        silently *untouched*.

        For each formatted output artifact kind, strictly honor its
        format contract.

        Whenever an output artifact is changed and contains a `Modified:
        <timestamp-modified-old/>` line, replace this with `Modified:
        <timestamp-modified/>`.

        <if condition="<getopt-option-dry/> is equal 'true'">

        Do *not* modify any output artifact: you *MUST* *NOT* call
        `Edit`, `Write`, `NotebookEdit`, `ase_task_save`, or any other
        filesystem-modifying tool or shell command. Instead, store the
        *complete* change set in *unified diff* format in
        <unified-diff/>, diffing every touched file against its current
        on-disk content and every touched `TASK` output against its
        plan text loaded via the `ase_task_load` MCP tool, so all
        context lines match *exactly* and the diff would apply
        *cleanly*.

        </if>
        <else>

        Apply the update directly to the output artifacts via the
        `Write`/`Edit` tools. For a `TASK` output, apply it via the
        `ase_task_save` MCP tool instead -- *NEVER* write a task plan
        file via `Write`/`Edit` or by executing a shell command.

        </else>

    5.  <if condition="<getopt-option-dry/> is not 'true' and at least one `SPEC` output artifact was changed">

        Validate the specification by calling the `ase_specbook_lint()`
        tool of the `ase` MCP server and reading its returned
        `diagnostics` array of `{ file, line, column, severity, message }`
        objects. If it is not empty, fix the reported problems in the
        affected `SPEC` artifacts via the `Write`/`Edit` tools and call
        the tool again -- for at most *three* rounds in total. Do not
        output anything, unless diagnostics remain after the last round,
        in which case output the following <template/>, listing one
        bullet line per remaining diagnostic:

        <template>
        ⧉ **ASE**: **REMAINING DIAGNOSTICS**:

        -   `<file/>:<line/>:<column/>`: <message/>
        [...]
        </template>

        </if>

    6.  <if condition="<getopt-option-dry/> is equal 'true'">

        Report the intended updates with the following <template/>.
        Set <fence/> to a run of backtick characters *one longer* than
        the longest backtick run occurring anywhere inside
        <unified-diff/>, but to at least three, so a diff which itself
        carries fenced code blocks cannot terminate the block
        prematurely:

        <template>
        ⧉ **ASE**: **INTENDED CHANGES** (dry run, nothing applied):

        <fence/>diff
        <unified-diff/>
        <fence/>
        </template>

        <if condition="<unified-diff/> is empty">

        Instead of the above <template/>, only output the following <template/>:

        <template>
        ⧉ **ASE**: **INTENDED CHANGES**: none -- all outputs already reflect source state
        </template>

        </if>

        </if>
        <else>

        Report the performed updates with the following <template/>, listing
        one bullet line per changed output file (with <file/> its
        project-relative path and <note/> an ultra-brief description of
        what was reconciled):

        <template>
        ⧉ **ASE**: **UPDATED ARTIFACTS**:

        -   `<file/>`: <note/>
        [...]
        </template>

        <if condition="no output artifact required any change">

        Instead of the above <template/>, only output the following <template/>:

        <template>
        ⧉ **ASE**: **UPDATED ARTIFACTS**: none -- all outputs already reflected source state
        </template>

        </if>

        </else>

    7.  Report the collected decisions:

        <expand name="decision-report"
            arg1="✪ skill: **ase-sync-reconcile**"></expand>

    8.  Finally, give the closing hints by expanding the following
        (which, depending on the configured <ase-guidance-level/>, may
        each expand into nothing and hence emit no output at all):

        <if condition="<getopt-option-dry/> is equal 'true' and <unified-diff/> is not empty">
        <ase-tpl-hint level="normal">
        Re-run `/ase-sync-reconcile` without `--dry` to apply the intended changes.
        </ase-tpl-hint>
        </if>

        <if condition="<getopt-option-dry/> is not 'true' and at least one output artifact was changed">
        <ase-tpl-hint level="normal">
        Use `/ase-sync-export` to re-materialize the derived export files of the reconciled artifacts.
        </ase-tpl-hint>
        </if>

        <if condition="<source/> contains `SPEC` and <target/> contains `CODE`">
        <ase-tpl-hint level="normal">
        Use `/ase-spec-grill` beforehand to clarify the open points of the specification persistently in the specification itself, so a reconciliation has nothing left to interpret.
        </ase-tpl-hint>
        </if>

        <ase-tpl-hint level="verbose">
        Use `/ase-sync-reconcile --bidirectional` to align target and source against *each other*, `--operation` to restrict the applied operations, `--dry` to preview the changes as a unified diff, `--grill` to decide the open points yourself, `--ground` to ground the reconciliation in facts, and a trailing `<hint>` argument to narrow the reconciliation.
        </ase-tpl-hint>

    </step>

</flow>

