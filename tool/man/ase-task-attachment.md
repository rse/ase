# ase-task-attachment(1) -- Get or Set the Payload of a Task Attachment

## SYNOPSIS

`ase task attachment get`
\[`-o`|`--output` *path*\]
*id* *type*

`ase task attachment set`
\[`-d`|`--desc` *text*\]
*id* *type* \[*path*\]

## DESCRIPTION

**ase task attachment** transfers the embedded payload (`Data`) of an
attachment of a task (see `ase-task`(1)) between the task store and a
local file or pipe, so a large payload, like the unified diff of a
change set, never has to pass through an agent. The attachment is
addressed by the exact value *type* of its `Type` key, like
`text/x-diff; charset=utf-8; kind="draft"`, where the last attachment
of this *type* is taken.

**ase task attachment get** writes the payload unchanged to standard
output, resp. to the local *path* of `--output`. It fails if the task
has no attachment of the *type* with an embedded payload.

**ase task attachment set** sets the payload of the attachment of the
*type*, reading it from the local *path*, else (without *path*, or with
`-`) from standard input, which then has to be piped. It replaces the
attachment in place, keeping its creation time and, unless given, its
description, or appends a new one, and stamps its modification time.
The `Modified` key of the plan stays untouched.

The files of a task are transferred through `ase-task-file`(1) only,
so both subcommands refuse them, and the usage attachment is changed by
bookings only, so **set** refuses it.

## OPTIONS

- \[`-h`|`--help`\]:
  Show usage information and exit.

- \[`-o`|`--output` *path*\]:
  The local file to write the payload to (default: standard output).

- \[`-d`|`--desc` *text*\]:
  The single-line description of the attachment (its `Desc` key).

## ARGUMENTS

- *id*:
  The id of the task, matching `[A-Za-z0-9#][A-Za-z0-9#_-]*`.

- *type*:
  The exact value of the `Type` key of the attachment.

- *path*:
  The local file to read the payload from (`-` for standard input),
  which has to be UTF-8 text.

## EXIT STATUS

`0` on success, `1` if the task or (for **get**) the attachment does
not exist, the *type* is the one of a file or (for **set**) of the
usage attachment, or the payload is no UTF-8 text.

## EXAMPLES

```sh
# store the staged changes of a worktree as the implementation draft
$ git diff --cached --binary HEAD | \
  ase task attachment set -d "base $(git rev-parse HEAD)" json-export 'text/x-diff; charset=utf-8; kind="draft"'

# apply the implementation draft to the working copy
$ ase task attachment get json-export 'text/x-diff; charset=utf-8; kind="draft"' | git apply --3way
```

## SEE ALSO

`ase`(1), `ase-task`(1), `ase-task-file`(1), `ase-task-load`(1).

## AUTHOR

Dr. Ralf S. Engelschall <rse@engelschall.com>
