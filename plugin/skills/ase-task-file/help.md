
##  NAME

`ase-task-file` - Manage Task Files

##  SYNOPSIS

`ase-task-file`
    [`--help`|`-h`]
    [*id*`:`] [*instruction*]

##  DESCRIPTION

The `ase-task-file` skill manages the *files* attached to a *task plan*:
arbitrary text or binary files (like screenshots, logs, or data samples)
which are carried along with the plan, as attachments of the kind
`file`, each identified by its *name*. Following a free-text
*instruction*, it lists the files, adds a local file (or a text given
inline), gets a file (showing its content, or saving it to a local
path), replaces a file, or deletes a file.

Local files are transferred with the `ase task file` CLI command, all
other operations use the `ase_task_file` MCP tool. Without an
*instruction*, the files are listed.

A file name consists of letters, digits, `.`, `_`, and `-` only, has at
most 100 characters, and does not start with `.` or `-`, where a local
file is stored under its base name with every run of other characters
replaced by `-`. A file has at most 4 MiB, and all files of a task
together take at most 8 MiB, where binary content is stored base64
encoded (taking a third more). With a GitHub task store, a file has at
most 256 KiB as stored (including a small header), i.e., a binary file
at most about 190 KB. With a GitLab task store, the limit is the one of
the GitLab instance (1 MiB by default). Adding a file of an existing name and
replacing, getting, or deleting a missing file fail. Replacing a file
keeps its description and MIME type, unless given.

The files do not depend on the plan, so they never become stale. They
are shown on the `▶ files` tab of the task boards, too.

##  ARGUMENTS

-   *id*`:`:
    The unique identifier of the task plan, with a trailing colon.
    If omitted, the current task id is used.

-   *instruction*:
    What to do with the files of the task plan, in free text, naming
    the files, local paths, and optionally a MIME type and a
    description. If omitted, the files are listed.

##  SCENARIOS

-   You want a screenshot, log, or data sample carried along with a task plan
-   You want to know which files a task plan carries
-   You want a file of a task plan shown, saved locally, replaced, or deleted

##  EXAMPLES

List the files of the current task plan:

```text
❯ /ase-task-file
```

Add a local screenshot to a specific task plan:

```text
❯ /ase-task-file hello: add ./shots/login-error.png as "login dialog failure"
```

Save a file of the current task plan locally:

```text
❯ /ase-task-file get trace.log to /tmp/trace.log
```

Replace and delete files:

```text
❯ /ase-task-file replace sample.json by ./data/sample-v2.json, then delete old.csv
```

##  SEE ALSO

[`ase-task-view`](../ase-task-view/help.md), [`ase-meta-sketch`](../ase-meta-sketch/help.md),
[`ase-task-edit`](../ase-task-edit/help.md), [`ase-task-research`](../ase-task-research/help.md).
