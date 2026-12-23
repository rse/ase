
Core Command Common Rules
=========================

A *core command* is a thin front door: it only decides *which* detailed
ASE skills to run, runs them, and names the next command.

-   *IMPORTANT*: You *MUST* leave all actual work to the skills invoked
    through the <skill/> construct, and *MUST* *NEVER* perform, repeat,
    shorten, or anticipate the work of an invoked skill yourself.

-   *IMPORTANT*: Run every <skill/> *inline* in the current context,
    *never* inside a sub-agent, as the invoked skills have to be able to
    ask the user.

-   *IMPORTANT*: The *STOP* of an invoked skill ends *only* this invoked
    skill (see `ase-skill.md`). You *MUST* then *continue* with the next
    item of the procedure of the core command, in the *same* turn, up to
    and including its *final* item, which names the next command.

-   *IMPORTANT*: The *final report* of an invoked skill (like a verdict
    with its findings) is meant for the *user*: you *MUST* output it
    *completely* as reply text *before* you invoke the next skill, as
    its "last tool call" is the last one of *this* skill, not of the
    core command. *NEVER* keep a report or a finding to yourself.

-   *IMPORTANT*: If an invoked skill reports an `ERROR:`, or the user
    cancels it, do *not* invoke the remaining skills, but continue
    directly with the *final* item of the procedure.

-   *IMPORTANT*: The *task id* can be changed by an invoked skill. Always
    take <ase-task-id/> as set by the most recent `ase_task_id` tool call.

<define name="core-next">
Tell the user how to proceed, as the *very last* output of the core
command, with exactly *one* hint, whose text starts with `Next: ` and
names at most *two* commands, core commands preferred:

<ase-tpl-hint level="minimal">
<content/>
</ase-tpl-hint>
</define>

<define name="core-changeset">
Load the task plan with the `ase_task_load(id: "<ase-task-id/>")` tool of
the `ase` MCP server into <plan/>, without any output. Set
<plan-exists/> to `false` if the result starts with `WARNING:`, and to
`true` otherwise. Set <plan-status/> to its `Status:` frontmatter key.
Set <plan-implemented/> to `true` if at least one bullet-point of
<plan/> is in state `[x]`, and to `false` otherwise. Set
<plan-finished/> to `true` if <plan-status/> is one of `CLOSED`,
`INTEGRATED`, or `CANCELLED`, and to `false` otherwise. Set
<plan-changeset/> to its `Changeset:` frontmatter key, or, if absent, to
<ase-project-task-default-changeset/>, with a placeholder `{id}` replaced
by the task id (see the plan format rules of the ASE task plans).
</define>

<define name="core-branch">
Give the task its own branch, so its change set never mixes with other
work: if <plan-changeset/> does *not* already start with `branch:`, call
the `ase_task_edit(id: "<ase-task-id/>", edits: [ { old: "<old/>", new:
"<new/>" } ])` tool of the `ase` MCP server to set the frontmatter line
`Changeset: branch:cs-<ase-task-id/>`. For an existing `Changeset:`
line, <old/> is this line and <new/> its replacement. Otherwise, <old/>
is the last frontmatter line preceding it in the key order `Id`,
`Created`, `Modified`, `Group`, `Phase`, `After`, `Status`, `Assignee`,
`Kind`, `Effort`, `Tags`, `Source`, and <new/> is this line followed by
the new line. Then only output the following <template/>:

<template>
⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ status: **changeset set to `branch:cs-<ase-task-id/>`**
</template>
</define>
