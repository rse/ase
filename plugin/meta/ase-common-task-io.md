
Task Skill Common Steps: Task Id, Loading, and Saving
=====================================================

<define name="task-react-id">

The option parser of the skill (`getopt` with `arg3="colon-or-bare"`)
has already split off a task id prefix `<id>:` resp. a sole task id
`<id>` from <instruction/> into <getopt-task/>.

1.  <if condition="<instruction/> is NOT empty">
    The argument is neither empty nor a valid task id. As this
    skill only accepts an optional `[<id>]` argument and *never*
    a free-text instruction, only output the following <template/>
    and then immediately *STOP* processing the entire current skill:

    <template>
    ⧉ **ASE**: ☻ skill: **<arg1/>**, ▶ ERROR: expected single `[<id>]` argument
    </template>

    Directly *after* this error <template/>, and *before* stopping,
    give the corrective hint by expanding the following (which,
    depending on the configured <ase-guidance-level/>, may expand into
    nothing and hence emit no output at all):

    <ase-tpl-hint level="verbose">
    Run `/<arg1/> --help` for the accepted arguments of this skill, or use `/ase-help-intent` to have a fitting command proposed for a free-text intent.
    </ase-tpl-hint>
    </if>

2.  <elseif condition="<getopt-task/> is NOT empty">
    Set <ase-task-id><getopt-task/></ase-task-id> (set task id
    to the split-off task id), call the `ase_task_id(id:
    "<ase-task-id/>", session: "<ase-session-id/>")` tool from the
    `ase` MCP server to switch the task, and then only output the
    following <template/>:

    <template>
    ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ status: **task given**
    </template>
    </elseif>

</define>

<define name="task-load-content">

<if condition="
    <getopt-option-int-reuse-task/> is equal `true`
    *and* an `ase_task_save(id: '<ase-task-id/>', ...)` tool call
    exists earlier in the current session
    *and* no `ase_task_edit(id: '<ase-task-id/>', ...)` or
    `ase_task_status(id: '<ase-task-id/>', status: ...)` tool call, and
    no `ase task attachment set` command for <ase-task-id/>, follows the
    most recent such call
    *and* the `text` *argument* of the most recent such call carries
    no `Effort:` frontmatter key without <hash/> (a bare size like
    `Effort: M`, which the task store stamped or dropped on that save,
    see the plan format)
    *and* the `text` *output* of that call carries a `<task-plan-tag>`
    delimiter line, but no `NOTICE:` line about a merged change
">
    Set <text/> to the `text` *argument* of the most recent
    `ase_task_save(id: '<ase-task-id/>', ...)` tool call -- this is
    the *authoring form* of the plan and *MUST* *NOT* be confused
    with the `text` *output* field of that call -- *without*
    calling `ase_task_load` again, and set <task-tag/> to the content
    enclosed in the `<task-plan-tag>` delimiter line of the `text`
    *output* field of that call. Set <status>plan
    reused</status>. Do not output anything.
</if>
<else>
    Call the `ase_task_load(id: "<ase-task-id/>", tag: true)` tool of the
    `ase` MCP server to load the current task plan content in its
    *authoring form* -- the `variant` argument defaults to `source`
    -- with the payloads of all attachments *elided* to `[elided: <n/>
    lines]` markers -- the `attachments` argument defaults to `elided`
    -- and set <task-tag/> to the content enclosed in its trailing
    `<task-plan-tag>` delimiter line (the entity tag of the loaded plan,
    or empty if there is no such line) and <text/> to the `text` output
    field of this `ase_task_load` tool call *without* this delimiter
    line. Do not output anything related to
    this MCP tool call. Set <status>plan loaded</status>.
</else>

-   If <text/> starts with `ERROR:`:
    Handle it as a failed MCP tool call (see `ase-skill.md`), i.e.,
    output the corresponding error and *STOP* the skill, as a real
    load failure *MUST* *NOT* be mistaken for a not yet existing plan.

-   If <text/> starts with `WARNING:`:
    Set <task-content></task-content> (set task content to empty)
    and <task-tag></task-tag> (set task tag to empty).

-   If <text/> does NOT start with `ERROR:` and NOT with `WARNING:`:
    Set <task-content><text/></task-content> (set task content to text).

Only output the following <template/>:

<template>
⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ status: **<status/>**
</template>

</define>

<define name="task-save-content">

Save the task plan, where <arg1/> is the status of the save, the
optional <arg2/> tells how to re-apply the change of the skill onto a
reloaded plan, and the optional <arg3/> equal to `partial` tells to save
only the changed places. Set <save-status><arg1/></save-status>.

<if condition="<arg3/> is equal `partial` *and* <task-tag/> is not empty">
Take the difference of <task-content/> against <task-content/> as it was
after the last load, reuse, or save, and call the `ase_task_edit(id:
"<ase-task-id/>", edits: [ { old: "<old/>", new: "<new/>" }, ... ], tag:
true)` tool of the `ase` MCP server with one pair per changed place:
<old/> is copied verbatim from that earlier <task-content/>, including
its line breaks and blanks, and is unique in it also after the preceding
pairs were applied, <new/> is what <old/> became, and pairs do not
overlap. An insertion takes a unique adjacent line as <old/>, and this
line plus the inserted text as <new/>. Leave `Modified:` alone, as the
tool refreshes it. Set <task-tag/> to the content enclosed in the
`<task-plan-tag>` delimiter line of its output, and set <short-tag/> to
its first 8 characters, as the evidence of the save. As the tool may
have changed the stored plan (`Modified:`, a dropped `Effort:`), *never*
pass <task-content/> to `ase_task_save` afterwards without a reload.
</if>
<else>
Update <timestamp-modified/> with the current time in ISO-style
format, which has to be determined by calling the
`ase_timestamp(format: "yyyy-LL-dd HH:mm")` tool of the `ase`
MCP server and using the `text` field of its response. But if
only the frontmatter changed, i.e., the body of <task-content/> is
unchanged against the loaded plan, keep its `Modified:` value as
<timestamp-modified/> instead, as a frontmatter-only change *MUST*
*NOT* refresh it (see the plan format). If
<timestamp-created/> is still unset (because the plan content
had no `Created:` frontmatter key), set
<timestamp-created><timestamp-modified/></timestamp-created>
(fall back to the modified timestamp). Re-insert the current
<ase-task-id/>, the original <timestamp-created/>, and the
refreshed <timestamp-modified/> into the frontmatter keys `Id:`,
`Created:`, and `Modified:` of <task-content/>.

Call the `ase_task_save(id: "<ase-task-id/>", text:
"<task-content/>", tag: true)` tool of the `ase` MCP server to save the task
plan content in its *authoring form* -- if <task-tag/> is not empty,
additionally with the argument `base: "<task-tag/>"`, so a change of
the plan made meanwhile by anybody else is merged instead of silently
overwritten (and if <task-tag/> is empty, without it, so the save is
refused if the plan was created meanwhile by anybody else) -- the `tag: true` makes
its output carry the `<task-plan-tag>` delimiter line, which
lets a subsequent skill invoked with `--int-reuse-task` reuse the
just-saved plan instead of loading it again. Set <task-tag/> to the
content enclosed in this `<task-plan-tag>` delimiter line, and set
<short-tag/> to its first 8 characters, as the evidence of the save.
</else>

If the save is refused because the plan was *changed* meanwhile and
cannot be merged (resp. an <old/> does not match exactly once), and
<arg2/> is given and not empty, *recover* instead of failing
(overriding the generic MCP tool error handling): set <task-content/>
and <task-tag/> from a new `ase_task_load(id: "<ase-task-id/>", tag:
true)` tool call exactly as in the
`task-load-content` definition (without its output), re-apply the change
of the skill onto this reloaded <task-content/> as follows -- assuming
that the change made meanwhile does not affect it -- and then repeat
this definition from its beginning, keeping <save-status/>, at most
*three* save attempts in total: <arg2/> After such a recovery, set
<save-status><arg1/> -- re-applied after concurrent change</save-status>.
If the second `ase_task_edit` attempt is refused, too, recover once more,
but then save the complete plan by `ase_task_save` (as if <arg3/> were
not `partial`), so no change of the skill is lost.

On any other refusal (e.g. because the plan was created meanwhile or got
an invalid status transition), on a refusal without <arg2/>, or on a
refusal of the third save attempt, output the error message and stop the
skill. The `ase_task_save` and `ase_task_edit` MCP tools are the *only*
permitted ways to persist the task plan -- you *MUST* *NEVER* write the
plan file via `Write`/`Edit` or by executing a shell command. Do not
output anything related to the `ase_task_edit` or `ase_task_save` call
except the following <template/>:

<template>
⧉ **ASE**: ◉ task: **<ase-task-id/>**, ⌗ tag: **<short-tag/>**, ▶ status: **<save-status/>**
</template>

</define>
