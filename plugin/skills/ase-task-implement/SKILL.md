---
name: ase-task-implement
argument-hint: "[--next|-n &lt;option&gt;[,...]] [--worktree|-w &lt;name&gt;] [--changeset|-c worktree] [--draft|-d] [--stateless|-S] [&lt;id&gt;]"
description: >
    Implement current or given task plan, optionally as an implementation
    draft attachment only. Use when the user calls to "implement", "realize",
    "draft", "dry-run", or "test-drive" the "task", "plan", "spec", or
    "specification".
user-invocable: true
disable-model-invocation: false
---

Implement a Task Plan
=====================

Arguments: `$ARGUMENTS`

The arguments are the options `--worktree`|`-w` *name*, `--draft`|`-d`,
`--stateless`|`-S`, and an optional task *id* (default: the current task
id `<ase-task-id>` of the session context). Accept and ignore
`--next`|`-n` *value*, `--changeset`|`-c` `worktree`, and
`--int-reuse-task`. On any problem named below, output just a line
`▶ ERROR: <reason>` and stop.

1.  For a `--changeset` value other than `worktree`, or for `--draft`
    together with `--worktree`, report an error.

2.  Call the `ase_task_load(id: "<id>", tag: true)` tool of the `ase` MCP
    server. If no task plan exists, report an error. Remember the plan
    and the entity tag of the `<task-plan-tag>` line.

3.  Unless `--stateless` is given or `<ase-project-task-lifecycle>` of
    the session context is `solo`, call the `ase_task_status(id: "<id>",
    status: "IMPLEMENTING")` tool. If it fails, report its error.

4.  Determine the working directory:

    -   With `--worktree`: call `ase_worktree_path(id: "<name>", create:
        true)`, and create the worktree with `git worktree add -b <name>
        <path>` if the directory does not exist yet.
    -   With `--draft`: call `ase_worktree_path(id: "draft-<id>", temp:
        true, create: true)` (with every character of the task id other
        than letters, digits, `_`, and `-` replaced by `-`), remember the
        commit of `git rev-parse HEAD` as the base, and create the
        worktree with `git worktree add --detach <path> HEAD`.
    -   Otherwise: the current directory.

    Read and change files only below this directory.

5.  Implement the plan, in the style of the existing code. The
    bullet-points marked `[ ]`, `[?]`, and `[/]` are the work to do;
    skip the ones marked `[x]`, `[-]`, and `[>]`. Decide open details
    yourself. Then perform the checks of the `VERIFICATION (WHEN)`
    section of the plan, if it has one, once. Do not start a fix loop
    for failing checks.

6.  With `--draft`: run `git add --all` and `git diff --cached --binary
    HEAD` in the worktree, keep the output as the diff, and remove the
    worktree with `git worktree remove --force <path>`.

7.  Update the plan, changing nothing else of it:

    -   Mark every realized bullet-point, and every performed and passed
        check, as `[x]`, and every only partially done one as `[/]`.
    -   If a checkbox changed, set the `Modified:` frontmatter key to the
        result of the `ase_timestamp(format: "yyyy-LL-dd HH:mm")` tool.
    -   Unless `--stateless` is given or the lifecycle is `solo`, set the
        `Status:` frontmatter key to `IMPLEMENTED`, if no bullet-point
        is left as `[ ]`, `[?]`, or `[/]`, else to `STALLED`.
    -   With `--draft`: append the following attachment block to the end
        of the plan, replacing an existing block of the same `Type` (and
        then keeping its `Created` value), with every line of the diff
        -- including empty ones -- indented by exactly 4 spaces:

        ```text
        ---
        Type:      text/x-diff; charset=utf-8; kind="draft"
        Desc:      base <base-commit>
        Created:   <timestamp>
        Modified:  <value of the Modified: frontmatter key>
        Data:      |4+
            <diff>
        ```

    Persist the plan only with the `ase_task_save(id: "<id>", text:
    "<plan>", base: "<tag>")` tool. If the save is refused, load the plan
    again, redo this step on it, and save once more.

8.  Finish with one or two sentences on what was implemented and what
    is left open.
