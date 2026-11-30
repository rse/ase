# ase-task-chat(1) -- Chat with the Agent Tool about a Task

## SYNOPSIS

`ase task chat`
\[`-h`|`--help`\]
\[`-t`|`--tool` *tool*\]
\[`-n`|`--new`\]
*id*
\[`--` *tool-args* \[...\]\]

## DESCRIPTION

**ase task chat** runs the agent tool interactively in the terminal,
exactly like **ase-chat**(1), but in the named session `task:`*id* and
with the task *id* as the active task of the session, so the skills of
*ASE* default to this task.

Each task has its own *task chat* per agent tool: the first chat about
a task starts a new session of the agent tool, and every later chat
about the task resumes this session, so the conversation continues
where it ended. Use `--new` to replace the session of the task, e.g.
one which cannot be resumed anymore.

The terminal task board starts the same task chat on the key `x`
(see **ase-task-board**(1)).

## OPTIONS

- \[`-h`|`--help`\]:
  Show usage information and exit.

- \[`-t`|`--tool` *tool*\]:
  The agent tool to chat with: `claude`, `copilot`, or `codex` (see
  **ase-chat**(1)). Default: `$ASE_TOOL`, else `claude`.

- \[`-n`|`--new`\]:
  Create the session of the task anew, even if it exists.

## ARGUMENTS

- *id*:
  The id of the task, matching `[A-Za-z0-9#][A-Za-z0-9#_-]*`.

- \[`--` *tool-args* \[...\]\]:
  Additional options and arguments passed unchanged to the agent tool
  (see **ase-chat**(1)).

## ENVIRONMENT

- `ASE_TOOL`:
  The default of `--tool`.

## FILES

- *per-user state directory*`/chat/`*project-id*`.yaml`:
  The named sessions of each agent tool of the project, including the
  sessions `task:`*id* of the task chats (see **ase-chat**(1)).

## EXIT STATUS

The exit status of the agent tool, resp. `1` on a failure before (see
**ase-chat**(1)).

## EXAMPLES

```sh
# chat about a task, and later continue this chat
$ ase task chat json-export
$ ase task chat json-export

# chat about a task with GitHub Copilot CLI and an initial prompt
$ ase task chat --tool copilot json-export -- -i "summarize the plan"
```

## SEE ALSO

`ase`(1), `ase-chat`(1), `ase-task`(1), `ase-task-board`(1),
`ase-hook-session-start`(1).

## AUTHOR

Dr. Ralf S. Engelschall <rse@engelschall.com>
