
##  NAME

`ase-explain` - Explain the Code Base

##  SYNOPSIS

`ase-explain`
    [`--help`|`-h`]
    [*file* | *question*]

##  DESCRIPTION

The `ase-explain` skill explains a file, a symbol, or a behavior of the
code. Without an argument, or for a question about the project as a
whole, it gives an overview of the project. Nothing is changed.

##  ARGUMENTS

-   *file*:
    The file to explain, optionally with a line number.

-   *question*:
    The question to answer about the code.

##  SCENARIOS

-   You are new to a project and want an overview
-   You want to understand a piece of code before changing it

##  EXAMPLES

Get an overview of the project:

```text
❯ /ase-explain
```

Explain a file:

```text
❯ /ase-explain src/hello.js
```

##  SEE ALSO

[`ase-fix`](../ase-fix/help.md),
[`ase-plan`](../ase-plan/help.md),
[`ase-code-explain`](../ase-code-explain/help.md),
[`ase-code-insight`](../ase-code-insight/help.md).

