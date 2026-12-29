# ase-task-file(1) -- Manage the Files of a Task

## SYNOPSIS

`ase task file list`
*id*

`ase task file add`
\[`-t`|`--type` *mime*\]
\[`-d`|`--desc` *text*\]
*id* *name* \[*path*\]

`ase task file get`
\[`-o`|`--output` *path*\]
*id* *name*

`ase task file replace`
\[`-t`|`--type` *mime*\]
\[`-d`|`--desc` *text*\]
*id* *name* \[*path*\]

`ase task file delete`
*id* *name*

## DESCRIPTION

**ase task file** manages the *files* of a task (see `ase-task`(1)):
arbitrary text or binary files carried along with the task plan, each
attached to it as an attachment of the kind `file` and identified by
its *name*. As they do not depend on the plan, they never become stale,
and changing them leaves the `Modified` key of the plan alone. The task
boards show them on the `▶ files` tab of a task (see
`ase-task-board`(1)).

**ase task file list** lists the files of the task, one per line, with
their name, size in bytes, MIME type, modification time, and
description, separated by tabs.

**ase task file add** adds a file of the *name* to the task, reading
its content from the local *path*, else (without *path*, or with `-`)
from standard input, which then has to be piped. It fails if the task
has a file of the *name* already.

**ase task file get** writes the content of the file of the *name*
unchanged to standard output, resp. to the local *path* of `--output`.

**ase task file replace** replaces the content of the file of the
*name* like **add**, keeping its creation time, its description, and
its MIME type, unless given. It fails if the task has no file of the
*name*.

**ase task file delete** deletes the file of the *name*.

A text file (UTF-8 without control characters except tab and newline)
is stored verbatim, any other file as base64, taking a third more. A
file has at most 4 MiB, and all files of a task together take at most
8 MiB as stored, as every operation on a task transports its entire
plan with all its files. With a GitHub task store, a file has at most
256 KiB as stored (including a small header), i.e., a binary file at
most about 190 KB, and a larger one is refused. With a GitLab task
store, the limit is the one of the GitLab instance (1 MiB by default).

## OPTIONS

- \[`-h`|`--help`\]:
  Show usage information and exit.

- \[`-t`|`--type` *mime*\]:
  The MIME type of the file, like `image/png` (default: on **add**
  `text/plain; charset=utf-8` for a text file, else
  `application/octet-stream`, and on **replace** the one of the
  replaced file).

- \[`-d`|`--desc` *text*\]:
  A single-line description of the file (an empty one removes it on
  **replace**).

- \[`-o`|`--output` *path*\]:
  The local file to write the content to (default: standard output).

## ARGUMENTS

- *id*:
  The id of the task, matching `[A-Za-z0-9#][A-Za-z0-9#_-]*`.

- *name*:
  The name of the file, matching `[A-Za-z0-9_][A-Za-z0-9._-]*` with
  at most 100 characters.

- *path*:
  The local file to read the content from (`-` for standard input).

## EXIT STATUS

`0` on success, `1` if the task or (for **get**, **replace**, and
**delete**) the file does not exist, the file exists already (for
**add**), the name, MIME type, or description is invalid, or the file
exceeds its maximum size or the budget of all files of the task.

## EXAMPLES

```sh
# attach a screenshot to a task and list its files
$ ase task file add -d "login dialog failure" json-export login.png ./shots/login.png
$ ase task file list json-export

# fetch a file and replace it by a generated one
$ ase task file get -o trace.log json-export trace.log
$ ./run-tests 2>&1 | ase task file replace json-export trace.log

# delete a file
$ ase task file delete json-export login.png
```

## SEE ALSO

`ase`(1), `ase-task`(1), `ase-task-load`(1), `ase-task-board`(1).

## AUTHOR

Dr. Ralf S. Engelschall <rse@engelschall.com>
