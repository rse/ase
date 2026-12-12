---
name: ase-code-edit
argument-hint: "[--mode|-m auto|craft|refactor|resolve] [--worktree|-w &lt;name&gt;] [&lt;query&gt;|&lt;issue-id&gt;]"
description: >
    Edit Source Code: Use when the user wants to "edit" the code base in
    one shot from a query or a bare analyzer issue id like "P1", with
    optional Git worktree isolation.
user-invocable: true
disable-model-invocation: false
---

Edit Source Code
================

Arguments: `$ARGUMENTS`

The arguments are an optional `--mode`|`-m` *mode* (only a hint whether
to craft something new, refactor, or resolve a problem), an optional
`--worktree`|`-w` *name*, and the remaining text as the *query*.

1.  If the query is empty, ask the user in one sentence what to edit,
    and stop.

2.  If the entire query is an issue id (matching
    `^([a-zA-Z][a-zA-Z0-9_]*-)?[PT]\d+$`, like `P1`), call the
    `ase_kv_get(key: "ase-issue-<id>")` tool of the `ase` MCP server and
    use its value as the query. If the value is empty, tell the user
    that the issue is unknown, and stop.

3.  If `--worktree` is given, call the `ase_worktree_path(id: "<name>",
    create: true)` tool of the `ase` MCP server, create the worktree with
    `git worktree add -b <name> <path>` if the directory does not exist
    yet, and read and change files only below this directory.

4.  Read the code related to the query and make the change, in the
    style of the existing code. Decide open details yourself. Change
    nothing unrelated to the query. Keep code comments brief: they
    describe what the code does, not the constraints of the query.

5.  If the project has an obvious, fast lint or test command, run it
    once. Report a failure, but do not start a fix loop.

6.  If the query was an issue id, call the
    `ase_kv_delete(key: "ase-issue-<id>")` tool of the `ase` MCP server.

7.  Finish with one or two sentences on what was changed.
