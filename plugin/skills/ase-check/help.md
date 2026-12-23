
##  NAME

`ase-check` - Check a Change

##  SYNOPSIS

`ase-check`
    [`--help`|`-h`]
    [`--fix`|`-f`]
    [`--deep`|`-d`]
    [*id*]

##  DESCRIPTION

The `ase-check` skill tells whether a change can be shipped. It reviews
the change like a human reviewer would, and, if the change was built
from a plan, proves the claims of the plan by running their tests and
showing that these tests fail once the code is broken.

Without a built plan, all uncommitted changes are reviewed.

The final `CHECK VERDICT` is `SHIP` or `DO NOT SHIP`. It covers all
results together, so it can be `DO NOT SHIP` although the review approves
the change, for example because a claim of the plan failed.

##  OPTIONS

-   `--fix`|`-f`:
    Fix the findings automatically. For uncommitted changes only.

-   `--deep`|`-d`:
    Additionally analyze the code for logic, performance, and security problems. For uncommitted changes only.

##  ARGUMENTS

-   *id*:
    The task whose change to check. If omitted, the current task is used.

##  SCENARIOS

-   You want to know whether a change is really correct
-   You want the findings of a review fixed automatically

##  EXAMPLES

Check the change:

```text
❯ /ase-check
```

Check the change and fix the findings:

```text
❯ /ase-check --fix
```

##  SEE ALSO

[`ase-build`](../ase-build/help.md),
[`ase-ship`](../ase-ship/help.md),
[`ase-repo-review`](../ase-repo-review/help.md),
[`ase-task-prove`](../ase-task-prove/help.md),
[`ase-code-analyze`](../ase-code-analyze/help.md).

