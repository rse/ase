
Git WorkTree Operations
-----------------------

-   *IMPORTANT*: You *MUST* honor the following rule for *all* Git
    WorkTree operations of a skill, if your shell commands run in a
    *sandbox* (e.g. the Bash sandbox of *Anthropic Claude Code CLI*,
    which since 2.1.323 lets `git worktree add`, `move`, and `remove`
    fail as read-only, as well as the commits in a Git WorkTree the
    session was neither started in nor given):

    Run the commands `git worktree add`, `git worktree move`,
    `git worktree remove`, and `git worktree prune`, and every Git command
    writing into a Git WorkTree other than the working directory of
    the session (like `git add`, `git commit`, `git merge`, `git rebase`,
    `git reset`, or `git stash` there, resp. with a `-C` option naming it)
    *outside* the sandbox, i.e., for *Anthropic Claude Code CLI*, invoke
    the `Bash` tool with the parameter `dangerouslyDisableSandbox: true`
    for *exactly* these commands, and do not combine them with other
    commands in the same invocation. You *MUST* *NOT* run any other
    command outside the sandbox because of this rule. Without a sandbox,
    this rule changes nothing.

