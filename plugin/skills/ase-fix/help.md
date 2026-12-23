
##  NAME

`ase-fix` - Fix Something Directly

##  SYNOPSIS

`ase-fix`
    [`--help`|`-h`]
    [`--grill`|`-g`]
    *what*

##  DESCRIPTION

The `ase-fix` skill makes a small change directly in your working copy,
without a task plan. For a change which needs decisions or touches many
places, prefer `ase-plan`.

##  OPTIONS

-   `--grill`|`-g`:
    Ask the open questions before changing anything.

##  ARGUMENTS

-   *what*:
    The change to make, or the id of a reported problem like `P1`.

##  SCENARIOS

-   You want a bug fixed or a detail changed right away

##  EXAMPLES

Fix a bug:

```text
❯ /ase-fix the greeting misses its trailing exclamation mark
```

Clarify the change first:

```text
❯ /ase-fix --grill make the greeting configurable
```

##  SEE ALSO

[`ase-check`](../ase-check/help.md),
[`ase-plan`](../ase-plan/help.md),
[`ase-code-edit`](../ase-code-edit/help.md).

