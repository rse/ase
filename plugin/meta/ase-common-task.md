
Task Skill Common Steps
=======================

<define name="task-plan-only">

This skill is a *planning* skill: it changes *only* the task plan, and
the plan *only* through the `ase_task_save` and `ase_task_edit` tools of
the `ase` MCP server.
Even when an instruction is phrased as a direct request to change the
project (e.g. "add option X to file Y"), treat it as a change to be
*planned*, never as a change to be *performed*, and record it in the
plan only. While this skill runs, you *MUST* *NEVER* create, change, or
delete any project file -- neither via `Write`, `Edit`, `MultiEdit`, or
`NotebookEdit`, nor by executing a shell command -- but only read the
project files the plan requires. The plan is implemented *exclusively*
by the hand-off to the `ase-task-implement` skill via the `Skill` tool on
an explicit `IMPLEMENT` or `DRAFT` next step.

</define>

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

<define name="task-focus">

Resolve the plan sections under focus: treat <getopt-option-focus/> as a
comma-separated list of *section tokens*. Trim every token, then expand
the synonyms `SPEC` and `WHAT` to `SPECIFICATION`, the synonyms `DES` and
`HOW` to `DESIGN`, and the synonyms `VERIFY`, `VER`, and `WHEN` to
`VERIFICATION`, and expand the sentinel `all` (the default) to
`SPECIFICATION,DESIGN,VERIFICATION`. Set <sections/> to the resulting
list, *keeping the given order*. The getopt parser validates only the
*first* token, so you *MUST* validate each token yourself: if any token
is *empty*, *not* one of the recognized sections or synonyms (matched
*case-sensitively*), or results in a section already present in
<sections/>, bind <token/> to that offending token, then only output the
following <template/> and immediately *STOP* processing the entire
current skill:

<template>
⧉ **ASE**: ☻ skill: **<arg1/>**, ▶ ERROR: invalid `--focus` token: **<token/>**
</template>

Do not output anything else.

</define>

<define name="task-load-content">

<if condition="
    <getopt-option-int-reuse-task/> is equal `true`
    *and* an `ase_task_save(id: '<ase-task-id/>', ...)` tool call
    exists earlier in the current session
    *and* no `ase_task_edit(id: '<ase-task-id/>', ...)` tool call
    follows the most recent such call
    *and* the `text` *argument* of the most recent such call carries
    no `Effort:` frontmatter key without <hash/> (a bare size like
    `Effort: M`, which the task store stamped or dropped on that save,
    see the plan format)
    *and* the `text` *output* of that call carries a `<task-plan-tag>`
    delimiter line, but no `NOTICE:` line about a merged change
    *and* no `ase_task_edit(id: '<ase-task-id/>', ...)` tool call
    exists after that call in the current session
">
    Set <text/> to the `text` *argument* of the most recent
    `ase_task_save(id: '<ase-task-id/>', ...)` tool call -- this is
    the *authoring form* of the plan and *MUST NOT* be confused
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

<define name="task-ground-plan">

Before deriving any plan content from the <instruction/>, *ground* the
plan in the *current state* of the project, instead of deriving it from
the <instruction/> alone. Do not output anything during this grounding.

<if condition="<arg1/> is not empty">
The *code basis* of the task is the separate working copy <arg1/>
(e.g. a checkout of the branch of its `Source` key): resolve every
project-relative file path below relative to <arg1/> and read the
files *exclusively* from there, instead of from the current working
copy.
</if>

1.  Call the `ase_artifact_list(kind: [ "spec", "code", "infr" ])` tool
    of the `ase` MCP server *once* and read the returned `artifacts`
    array of `{ kind, files }` objects to obtain the project-relative
    file lists of the **Artifact Set**s `SPEC` (specification), `CODE`
    (source code), and `INFR` (infrastructure, like build, deployment,
    and operations configuration).

2.  From these file lists, determine the files which the <instruction/>
    *affects* or *depends on* -- the specification parts it touches or
    which constrain it, the source code modules, interfaces, and symbols
    it changes or uses, and the build, lint, test, packaging, and
    deployment configuration it relies on -- and *read* them. Read only
    the relevant files (or their relevant parts), not all files, but
    always consider all three **Artifact Set**s.

3.  Build a precise understanding of the *current state* and the
    *conventions* of the project (structure, naming, coding style, build,
    lint, and test procedures) from them.

Then derive the plan from this grounding, where:

-   the `##  SPECIFICATION (WHAT)` bullet-points are *consistent* with the
    existing specification, and explicitly state any intended deviation
    from it,
-   every exact value pinned by the specification or the <instruction/>
    (like version floors, limits, names, identifiers, and literal texts)
    is copied *verbatim* into the bullet-points depending on it, instead
    of being paraphrased or rounded,
-   the `##  DESIGN (HOW)` bullet-points name the *actual* files, modules,
    interfaces, symbols, and configuration items to change, and place new
    ones according to the existing structure and conventions, instead of
    naming hypothetical ones,
-   the `##  VERIFICATION (WHEN)` bullet-points (if any) refer to the
    *actual* build, lint, and test procedures of the project, and
-   if a `CHANGELOG.md` file exists in the project (or in any affected
    sub-package), the `##  DESIGN (HOW)` section *MUST* include an
    explicit `IMP` bullet-point describing the addition of a
    corresponding new entry to that `CHANGELOG.md` file, in its format
    as defined by the file `meta/ase-format-changelog.md` (read via the
    `Read` tool, with its file path formed by joining
    <ase-plugin-root/> and the file name with exactly *one* `/`
    separator), detected by its *Format Detection* rules and following
    its *Entry Quality* rules.

</define>

<define name="task-spec-format">

The `SPEC` artifacts are in scope, so -- unless already done earlier in
the current skill run -- use the `Read` tool to read the `SPEC` format
contract, i.e., the files `meta/ase-format-specbook.md` (the SpecBook
models and formats) and `meta/ase-format-spec.md` (the SpecBook project
instantiation), each with its file path formed by joining
<ase-plugin-root/> and the file name with exactly *one* `/` separator,
as <ase-plugin-root/> may or may not carry a trailing `/`. You *MUST*
then internalize and honor this `SPEC` format, plus the SpecBook schema
configuration of the project, in all following work on `SPEC`
artifacts. Do not output anything.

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
<timestamp-modified/> instead, as a frontmatter-only change *MUST
NOT* refresh it (see the plan format). If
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

<define name="task-next-select">

-   If <getopt-option-next/> is not equal to `none`:
    Treat <getopt-option-next/> as a comma-separated chronological
    list of pre-selected next-step tokens. *Split* it on `,`,
    take the *first* token as <head/>, and store the remaining
    tokens (joined back with `,`, or `none` if empty) into
    <getopt-option-next/> so downstream skills can consume the tail.

    -   If <head/> matches the regex `^(<arg2/>)$`:
        Honor the pre-selected token.
        Set <result><head/></result>.

    -   else:
        Only output the following <template/> and then immediately
        *STOP* processing the entire current skill:

        <template>
        ⧉ **ASE**: ☻ skill: **<arg1/>**, ▶ ERROR: invalid `--next` token: **<head/>**
        </template>

-   Else, i.e. <getopt-option-next/> was *originally* equal to `none`:

    In the following, you *MUST* *NOT* use your built-in
    <user-dialog-tool/> tool! Instead, you *MUST* just show a
    custom dialog according to the expanded `custom-dialog`
    definition. You *MUST* closely follow this definition:

    <expand name="custom-dialog" arg1="--other">
        <content/>
    </expand>

    If <result/> matches `OTHER: <text/>`, the user typed a free-text
    request instead of choosing an option: treat it as an implicit
    `DONE`, i.e., set <result>DONE</result>, and let the calling skill
    finish along its `DONE` dispatch (output its `DONE` template).
    Its *STOP* then ends only the skill, *not* the current turn:
    immediately afterwards, handle <text/> as a regular user request,
    outside of any skill, without re-opening this dialog.

</define>

<define name="task-next-handoff">

Set <args>--int-reuse-task</args>.
<if condition="<getopt-option-next/> is not equal `none`">
    Set <args><args/> --next <getopt-option-next/></args>
</if>
<if condition="<arg3/> is given and not empty">
    Set <args><args/> <arg3/></args>
</if>
Only output the following <template/> and then call the tool
`Skill(skill: "ase:<arg1/>", args: "<args/>")` to invoke the
`ase:<arg1/>` skill to continue with the updated plan. Immediately
stop processing the current skill once the `Skill` tool was used.

<template>
⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ status: **<arg2/>**
</template>

</define>
