
ase-task-implement: Attachment Changeset Steps
==============================================

<define name="attachment-prepare">
The change set is made and verified in a *temporary* worktree, detached
at <source-commit/>, and afterwards stored as an attachment of the plan
only, leaving all artifacts untouched. Its payload is transferred
between the worktree and the plan via the *diff file*
`<work-dir/>.diff` and the `ase task attachment` CLI command, so it
never passes through the context.

1.  <if condition="<candidate/> is not `true` and the backmatter of <task-content/> contains an attachment block with the `Type` key value `text/x-diff; charset=utf-8; kind="<changeset-name/>"`, whose `Desc` key carries no `merged <commit/>` value, and which is *stale* according to the plan <format/> (its `Modified` key is absent or older than the `Modified` key of the frontmatter)">
    The change set of a *previous* run was created for an *earlier*
    version of the plan, so building on it would silently carry over
    changes the plan no longer asks for, and dropping it would leave
    its `[x]` and `[/]` bullet-points unrealized. Only output the
    following <template/>, directly followed by the hint, and then
    immediately *STOP* processing the entire current skill, leaving the
    plan and the artifacts *untouched*:

    <template>
    ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ ERROR: change set attachment **<changeset-name/>** is **stale** (older than the plan)
    </template>

    <ase-tpl-hint level="minimal">
    Run `/ase-task-clear` to remove the attachment and reset the checkboxes of the plan, then run `/ase-task-implement --changeset <task-changeset/>` again.
    </ase-tpl-hint>
    </if>

2.  Set <work-hash/> to the first 8 characters of the output of the
    `ase_mint(type: "sha1", hint:
    "<ase-task-id/>:<changeset-name/>:implement")` tool of the `ase` MCP
    server, which keeps <work-id/> *unique* per task and attachment. Set
    <work-id/> to <ase-task-id/> with all characters other than `A-Z`,
    `a-z`, `0-9`, `_`, and `-` stripped, followed by
    `-<changeset-name/>-implement-<work-hash/>`, and determine
    <work-dir/> by calling the `ase_worktree_path(id: "<work-id/>", temp:
    true, create: true)` tool of the `ase` MCP server, which places it
    into the namespace of the *temporary* worktrees, disjoint from all
    other worktrees. You *MUST* *NEVER* assemble this path yourself.
    Set <attachment-type/> to
    `text/x-diff; charset=utf-8; kind="<changeset-name/>"`.

3.  <if condition="<work-dir/> exists">
    If <work-dir/> is a worktree registered according to
    `git worktree list --porcelain` and its record carries a `detached`
    line, it is the *leftover* of an earlier run which stopped before
    its cleanup, and its partial state must *not* be reused: remove it
    by running the commands `git worktree remove --force "<work-dir/>"`,
    `git worktree prune`, and `rm -f "<work-dir/>.diff"` (taken exactly
    as given), ignoring any failure. Otherwise, it is *not* owned by
    this skill, so only output the following <template/> and then
    immediately *STOP* processing the entire current skill, leaving
    <work-dir/> and the task plan *untouched*:

    <template>
    ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ ERROR: directory **<work-id/>** for attachment **<changeset-name/>** exists, but is no temporary worktree
    </template>
    </if>

4.  Create the worktree by running the command
    `git worktree add --detach "<work-dir/>" "<source-commit/>"` (taken
    exactly as given). As it starts at the source commit, *uncommitted*
    changes of the source are *not* carried over.

5.  <if condition="<candidate/> is not `true` (as a candidate always starts afresh and replaces an earlier one of its number) and the backmatter of <task-content/> contains an attachment block with the `Type` key value <attachment-type/>, whose `Desc` key carries no `merged <commit/>` value">
    This block carries the change set of a *previous* run, which
    realized the `[x]` and `[/]` bullet-points. A block whose `Desc` key
    carries a `merged <commit/>` value was already *delivered* by
    `ase-task-integrate`, so it is *not* re-applied, and the change set
    of this run starts afresh at the source commit and replaces it
    below. Re-establish it in the worktree by running the commands
    `cd "<origin-dir/>" && ase task attachment get -o "<work-dir/>.diff" "<ase-task-id/>" '<attachment-type/>'`
    and `git -C "<work-dir/>" apply --3way "<work-dir/>.diff"` (each
    taken exactly as given; the `cd` is mandatory, as the `ase` CLI of
    ASE versions before 2.2.1 resolves a throw-away task store inside
    <work-dir/>). If the `ase` command fails (e.g. in an older ASE
    version), instead fetch the payload via the
    `ase_task_attachment(id: "<ase-task-id/>", type:
    "<attachment-type/>")` tool of the `ase` MCP server, whose `text`
    output field is the payload *verbatim*, and apply it *verbatim*.
    Re-apply hunks which no longer apply to a meanwhile drifted source
    manually, reading them from the payload. Finally, run the command
    `rm -f "<work-dir/>.diff"`. The change set of this run is built *on
    top* of it, so the change set captured below is *cumulative*.
    </if>

If any of these sub-steps fails, remove the worktree and the diff file
as above (if created by sub-step 4), only output the following
<template/>, and then immediately *STOP* processing the entire current
skill, leaving the task plan *untouched*:

<template>
⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ ERROR: temporary worktree for attachment **<changeset-name/>** cannot be prepared
</template>
</define>

<define name="attachment-store">
Store the *cumulative* change set as the attachment <attachment-type/>
of the plan, *after* the checkboxes were persisted, so the `Modified`
key of the attachment never falls behind the one of the frontmatter:
set <store-desc/> to `base <source-commit/>`, directly followed by
<candidate-partial/> if <candidate/> is `true`, set <store-time/> to the
result of the `ase_timestamp()` tool of the `ase` MCP server and then
run the commands
`git -C "<work-dir/>" diff --cached --no-color --binary --output="<work-dir/>.diff" HEAD`
and
`cd "<origin-dir/>" && ase task attachment set -d "<store-desc/>" "<ase-task-id/>" '<attachment-type/>' "<work-dir/>.diff"`
(each taken exactly as given; the `cd` is mandatory, as the `ase` CLI of
ASE versions before 2.2.1 resolves a throw-away task store inside
<work-dir/>), which replaces an existing attachment block of this `Type`
in place (keeping its `Created` key) or appends a new one, and stamps
its `Modified` key. If the `ase` command fails (e.g. in an older ASE
version), or if a subsequent `ase_task_load(id: "<ase-task-id/>")` fails
or does not show an attachment block with the `Type` key value
<attachment-type/>, the `Desc` key value <store-desc/>, and a
`Modified` key not older than <store-time/> (as a block of a *previous*
run proves nothing), instead read the diff file and call the
`ase_task_edit(id: "<ase-task-id/>", attach: [ { type:
"<attachment-type/>", desc: "<store-desc/>", data: "<diff/>" }
])` tool of the `ase` MCP server, with <diff/> being the content of the
diff file *verbatim*. If this fails, too, the change set was *not*
stored: keep the worktree and the diff file as its only copy, treat the
change set as *not* applied successfully, and append the open point
naming <work-dir/> and the diff file to <open-points/>. Otherwise,
remove the temporary worktree and the diff file by running the commands
`git worktree remove --force "<work-dir/>"` and
`rm -f "<work-dir/>.diff"` (taken exactly as given). Do not output
anything.
</define>
