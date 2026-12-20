
ase-task-implement: Branch Changeset Steps
==========================================

<define name="branch-prepare">
The change set is *committed* onto the branch <changeset-name/> inside a
worktree carrying this branch. Determine the *existing worktrees* by
running the command `git worktree list --porcelain` (taken exactly as
given).

-   If the branch <changeset-name/> is checked out in a registered
    worktree, set <work-dir/> to its directory, <work-label/> to its
    path, and <work-created>false</work-created>, as this
    *pre-existing* worktree is never removed by this skill. If the
    command `git -C "<work-dir/>" status --porcelain` reports any
    output, the change set could not be committed separately, so only
    output the following <template/> and then immediately *STOP*
    processing the entire current skill:

    <template>
    ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ ERROR: worktree **<work-label/>** of branch **<changeset-name/>** has uncommitted changes
    </template>

-   Otherwise, set <work-id/> to <changeset-name/> with every character
    other than `A-Z`, `a-z`, `0-9`, `_`, and `-` replaced by `-`, then
    every run of multiple `-` reduced to a single `-`, and finally all
    leading and trailing `-` and `_` removed (e.g., `feature-x` for
    `feature/-x`), determine <work-dir/> by calling the
    `ase_worktree_path(id: "<work-id/>", create: true)` tool of the
    `ase` MCP server (you *MUST* *NEVER* assemble this path yourself),
    and set <work-label>.ase/worktree/<work-id/></work-label>. If this
    tool call fails or the directory <work-dir/> already exists, only
    output the following <template/> and then immediately *STOP*
    processing the entire current skill:

    <template>
    ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ ERROR: worktree **<work-id/>** for branch **<changeset-name/>** cannot be created
    </template>

    If the branch <changeset-name/> exists according to
    `git branch --list`, create the worktree by running the command
    `git worktree add "<work-dir/>" "<changeset-name/>"`, otherwise
    create the branch from the source together with the worktree by
    running the command
    `git worktree add -b "<changeset-name/>" "<work-dir/>" "<source-commit/>"`
    (each taken exactly as given). If the command fails, only output
    the same error <template/> as above and then immediately *STOP*
    processing the entire current skill. Otherwise, set
    <work-created>true</work-created> and only output the following
    <template/>:

    <template>
    ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ◉ worktree: **<work-label/>**, ⎇ branch: **<changeset-name/>**, ▶ status: **worktree created**
    </template>

</define>

<define name="branch-store">
Stage the change set by running the command
`git -C "<work-dir/>" add --all`. If the command
`git -C "<work-dir/>" diff --cached --name-only` lists any files (judge
by its *output*, never by its exit status), craft a commit <message/>
in the format `<type/>: <summary/>`, where <type/> is one of `FEATURE`,
`IMPROVEMENT`, `BUGFIX`, `UPDATE`, `CLEANUP`, or `REFACTOR` and
<summary/> is a 60-80 character, imperative-mood summary of the task
plan without a trailing period, without Markdown formatting, and
without any double-quote (`"`), backtick (`` ` ``), dollar (`$`), or
backslash (`\`) characters, and commit the change set by running the
command `git -C "<work-dir/>" commit -m "<message/>"`. Never add
`Co-Authored-By` trailers to commit messages. If the commit fails,
treat the change set as *not* applied successfully.

Set <work-removed>false</work-removed>. If <getopt-option-no-cleanup/>
is not equal `true`, <work-created/> is `true`, and the commit (if any)
succeeded, the change set lives on the branch alone, so remove the
worktree created by this run by running the commands
`git worktree remove "<work-dir/>"` and `git worktree prune` (taken
exactly as given, *never* with `--force`, so a worktree with
uncommitted changes is kept), and set <work-removed>true</work-removed>
if the removal succeeded. Do not output anything.
</define>
