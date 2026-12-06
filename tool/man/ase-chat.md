# ase-chat(1) -- Chat with the Agent Tool

## SYNOPSIS

`ase chat`
\[`-h`|`--help`\]
\[`-t`|`--tool` *tool*\]
\[`-s`|`--session` *name*\]
\[`-n`|`--new`\]
\[`-d`|`--detachable`\]
\[`-i`|`--idle` *minutes*\]
\[`-k`|`--kill`\]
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

With `--detachable`, the chat in a named session runs in a
pseudo-terminal of the *ASE* service of the project (started on demand,
see **ase-service**(1)), with the environment of **ase chat**, and the
terminal is attached to it, so

- the chat is detached from with `Alt`+`X` (or by closing the
  terminal) and keeps running, and a later **ase chat** `--detachable`
  in the named session shows its entire output again and continues it,

- a detachable chat can be attached to from several terminals at
  once (and, for a task chat, from the web board, see
  **ase-task-board**(1)), where it has the size of the smallest of
  them, and

- the detachable chats run in parallel.

In macOS terminals, `Option`+`X` detaches where `Option` acts as
`Alt` (resp. `Meta`), and also in the keyboard layouts where it types `≈`
(e.g., US, British, German, Swiss, French, and Spanish), so a typed
lone `≈` always detaches.

Attaching to a running detachable chat accepts neither `--new`,
`--idle`, nor *tool-args*. A detachable chat which no terminal is
attached to ends after the minutes of `--idle` (default: the
configuration key `agent.chat.idle`, else 120, where `0` means never),
but not while Claude is still working on a turn (then once it is done),
on `--kill`, and with the *ASE* service, while its named session stays
resumable. The pseudo-terminal requires the optional dependency
`node-pty` of *ASE*: if it could not be installed (e.g., without a
prebuilt binary for the platform and without build tools), only the
chats without `--detachable` are available. The same holds for an
*ASE* service without authentication (`project.service.auth` set to
`none`, see **ase-config**(1)).

The chats about tasks of **ase-task-chat**(1) are chats in the named
sessions `task:`*id*, and the board chats of **ase-task-board**(1) are
chats in the named sessions `board:`*name*, which hence both never
clash with the other sessions named by the user. Both can also be
given to `--session`, e.g. to attach to their detachable chats, where
`task:`*id* makes the task the active task of the chat, and
`board:`*name* requires the agent tool `claude`.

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
  `[A-Za-z0-9#][A-Za-z0-9#_-]*`, resp. the session `task:`*id* of a
  task chat or `board:`*name* of a board chat.

- \[`-n`|`--new`\]:
  Create the named session anew, even if it exists. Requires
  `--session`.

- \[`-d`|`--detachable`\]:
  Run the chat in the *ASE* service, detachable with `Alt`+`X`, resp.
  attach to it if it runs already. Requires `--session`.

- \[`-i`|`--idle` *minutes*\]:
  The minutes without an attached terminal after which the started
  detachable chat ends, where `0` means never. Requires
  `--detachable`. Default: `agent.chat.idle` of **ase-config**(1),
  else `120`.

- \[`-k`|`--kill`\]:
  End the running detachable chat in the named session, where a
  terminal still attached to it ends with an error, and keep the named
  session resumable. Requires `--session`.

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

- *per-user state directory*`/chat/`*project-basename*`.yaml`:
  The named sessions of each agent tool of the project, where the
  per-user state directory is described in **ase**(1).

## EXIT STATUS

The exit status of the agent tool, `0` on detaching and on ending a
chat with `--kill`, resp. `1` on a failure (like a missing terminal on
standard input or output, a missing agent tool, a rejected option of
the agent tool, a missing `node-pty`, a lost connection to the *ASE*
service, or no running detachable chat on `--kill`).

## EXAMPLES

```sh
# chat in a new, unnamed session
$ ase chat

# chat in a named session with a particular model, and later continue it
$ ase chat --session review -- --model opus
$ ase chat --session review

# chat with OpenAI Codex CLI in a named session, starting it anew
$ ase chat --tool codex --session review --new

# chat detachable in a named session, detach with Alt+X, and later attach again
$ ase chat --detachable --session review
$ ase chat --detachable --session review

# chat detachable without ending while detached, and later end it explicitly
$ ase chat --detachable --idle 0 --session review
$ ase chat --kill --session review
```

## SEE ALSO

`ase`(1), `ase-task-chat`(1), `ase-service`(1), `ase-hook-session-start`(1).

## AUTHOR

Dr. Ralf S. Engelschall <rse@engelschall.com>
