# ase-chat(1) -- Chat with the Agent Tool

## SYNOPSIS

`ase chat`
\[`-h`|`--help`\]
\[`-t`|`--tool` *tool*\]
\[`-s`|`--session` *name*\]
\[`-n`|`--new`\]
\[`--` *tool-args* \[...\]\]

## DESCRIPTION

**ase chat** runs the agent tool interactively in the terminal, in the
root directory of the project and without the context of an agent tool
session it was started from (e.g. from the shell of an agent tool). The
agent tool keeps the terminal until it ends.

Without `--session`, each chat runs in a new, unnamed session of the
agent tool. With `--session`, the chat runs in the *named session*
*name* of the agent tool: the first chat under a name starts a new
session of the agent tool, and every later chat under the name resumes
this session, so the conversation continues where it ended. Each agent
tool has its own sessions, and the named session is kept even if the
agent tool ends with a non-zero exit status. Use `--new` to replace a
named session, e.g. one which cannot be resumed anymore.

The chats about tasks of **ase-task-chat**(1) are chats in the named
sessions `task:`*id*, which hence never clash with the sessions named
by the user.

## OPTIONS

- \[`-h`|`--help`\]:
  Show usage information and exit.

- \[`-t`|`--tool` *tool*\]:
  The agent tool to chat with: `claude`, `copilot`, or `codex`
  (`copilot` requires a GitHub Copilot CLI supporting `--session-id`
  for new sessions, and `codex` an OpenAI Codex CLI providing
  `codex app-server`). Default: `$ASE_TOOL`, else `claude`.

- \[`-s`|`--session` *name*\]:
  The name of the session to resume, else to create, matching
  `[A-Za-z0-9#][A-Za-z0-9#_-]*`.

- \[`-n`|`--new`\]:
  Create the named session anew, even if it exists. Requires
  `--session`.

## ARGUMENTS

- \[`--` *tool-args* \[...\]\]:
  Additional options and arguments passed unchanged to the agent tool,
  like a model or an initial prompt. The options of the agent tool
  which select or create a different session (like `--resume`,
  `--continue`, or `--session-id`) are rejected.

## ENVIRONMENT

- `ASE_TOOL`:
  The default of `--tool`.

## FILES

- *per-user state directory*`/chat/`*project-id*`.yaml`:
  The named sessions of each agent tool of the project, where the
  per-user state directory is described in **ase**(1).

## EXIT STATUS

The exit status of the agent tool, resp. `1` on a failure before (like
a missing terminal on standard input or output, a missing agent tool,
or a rejected option of the agent tool).

## EXAMPLES

```sh
# chat in a new, unnamed session
$ ase chat

# chat in a named session with a particular model, and later continue it
$ ase chat --session review -- --model opus
$ ase chat --session review

# chat with OpenAI Codex CLI in a named session, starting it anew
$ ase chat --tool codex --session review --new
```

## SEE ALSO

`ase`(1), `ase-task-chat`(1), `ase-hook-session-start`(1).

## AUTHOR

Dr. Ralf S. Engelschall <rse@engelschall.com>
