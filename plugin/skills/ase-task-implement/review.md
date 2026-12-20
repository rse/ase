
ase-task-implement: Review Steps
================================

<define name="review-baseline">
Before modifying any artifact, capture the *baseline* of <work-dir/>, so
the review can tell the changes of this run from uncommitted changes
already present there: set <baseline-status/> to the output of the
command `git -C "<work-dir/>" status --porcelain --untracked-files=all`
and <baseline-hashes/> to the output of the command
`git -C "<work-dir/>" hash-object -- <file/> [...]` for its listed, not
deleted files <file/> (empty if none). Do not output anything.
</define>

<define name="review-run">
Set <run-files/> to the JSON array of the files listed by the command
`git -C "<work-dir/>" status --porcelain --untracked-files=all` which
this run changed: those absent from <baseline-status/>, with a changed
status line, or with a content hash differing from <baseline-hashes/>.
If <run-files/> is empty, *skip* the rest of this definition.

Review the change set with a *fresh context*, as the implementing
context shares the blind spots of its author. Set <review-part/> to
empty if <baseline-status/> is empty, and to
` -- part: files <run-files/>` otherwise, so uncommitted changes present
before this run are neither reviewed nor fixed:

1.  Invoke *exactly once* (apart from the single retry below) the tool:

    ```text
        Agent(
            description:       "Review Investigation",
            subagent_type:     "ase:ase-repo-review",
            prompt:            "Review in focused mode the changes of scope: staged and unstaged in worktree <work-dir/><review-part/>",
            run_in_background: false
        )
    ```

    Parse its single result message as a JSON object (if it is wrapped
    into a code fence or surrounded by prose, parse just its outermost
    `{...}` object) and set <findings/> to its `findings` field. If no
    such object with a `findings` list can be parsed, invoke the tool
    *once* more with ` -- return ONLY the JSON object` appended to its
    `prompt`. If this fails again, append the open point that the review
    returned no parseable result to <open-points/>, *skip* the remaining
    items of this definition, and *continue* processing. You *MUST*
    *NEVER* invent findings.

2.  Drop every finding of severity `ACCEPTED`, and *re-grade* every
    other one by its *effect*: what a user of the software or a later
    developer actually gets if the change set ships as-is -- not the
    label of the reviewer, and not whether the plan mentions the
    triggering case. A finding which demands something contradicting
    the plan, or realizing a `[-]` or `[>]` point, is *declined*.

3.  Append every finding re-graded to `LOW` as a *deferred minor*, with
    its location, to <open-points/>, without fixing it.

4.  Fix every finding re-graded to `HIGH` or `MEDIUM` in *one single*
    pass inside <work-dir/>, honoring the plan and the internalized
    tenets, and never touching the uncommitted changes present before
    this run. Collect every such finding you decide *not* to fix, and
    every declined finding, in <decisions/>, regardless of the
    *Relevant* condition of `decision-collect`, with the focus id of its
    most related point of the plan (`IMP` if there is none) and why the
    change set stands.
    <if condition="<task-content/> contains a `##  VERIFICATION (WHEN)` section heading">
    Verify each fix of a behavioral defect by a test which reproduces
    the finding, observed *failing* before and *passing* after the fix,
    and finally re-run *all* checks of the `REG` and `CON` points
    performed before, so the checkboxes below reflect the *final* change
    set. A fix without a test which failed first is *unverified*: append
    it to <open-points/>.
    </if>
    There is *no* second review and *no* second fix pass: append
    whatever remains unfixed to <open-points/>.

5.  Set <n-fixed/>, <n-deferred/>, and <n-declined/> to the number of
    fixed, deferred, and declined or not fixed findings, and only output
    the following <template/>:

    <template>
    ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ status: **change set reviewed** (<n-fixed/> fixed, <n-deferred/> deferred, <n-declined/> declined)
    </template>

</define>
