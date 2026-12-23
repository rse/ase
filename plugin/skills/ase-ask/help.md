
##  NAME

`ase-ask` - Ask for the Fitting Command

##  SYNOPSIS

`ase-ask`
    [`--help`|`-h`]
    *intent*

##  DESCRIPTION

The `ase-ask` skill is the way to everything the other core commands do
not cover. It matches your intent against all ASE skills, proposes the
fitting commands with their options, and runs the one you choose.

##  ARGUMENTS

-   *intent*:
    What you want to achieve, in your own words.

##  SCENARIOS

-   You know what you want, but not which command does it

##  EXAMPLES

Find the command for an intent:

```text
❯ /ase-ask proofread the README
```

##  SEE ALSO

[`ase-help-intent`](../ase-help-intent/help.md),
[`ase-help-skill`](../ase-help-skill/help.md).

