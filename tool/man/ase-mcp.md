# ase-mcp(1) -- Bridge Stdio MCP to the Per-Project Service

## SYNOPSIS

`ase mcp`
\[`-h`|`--help`\]

## DESCRIPTION

**ase mcp** is a Model-Context-Protocol (MCP) server speaking the
stdio transport: it accepts MCP messages on standard input, forwards
them to the per-project background service of `ase-service`(1) via the
Streamable HTTP transport (`http://127.0.0.1:`*port*`/mcp`), and writes
the responses to standard output.

It is configured as the stdio MCP server `ase` of the *ASE* plugin in
the agent tool and is not intended to be invoked directly by end users.
All log messages go to standard error (or to the file of the global
`--log-file` option), as standard output carries the MCP protocol.

On start, the bridge answers all MCP messages except the tool calls
in-process through the same set of MCP tools the service provides
(covering the MCP handshake and the tool listing), so a slow service
start never exceeds the MCP connect timeout of the agent tool, while it
holds back the tool calls. In
the background, the service of the project is probed and auto-started
(via `ase service start`) if it is not running yet. Once the service is
connected, the held tool calls are forwarded, all further messages go
to the service, and a tool listing answered in-process is announced as
changed (`notifications/tools/list_changed`), so the agent tool re-lists
the tools of the actually running service.

The bridge then lives as long as its standard input is open, and is
robust against a vanishing service:

- Messages arriving while no service connection exists are buffered
  (up to 100 messages, dropping the oldest ones on overflow) and sent
  once the connection is (re-)established. A request dropped on
  overflow or still buffered after 120 seconds is answered with a
  JSON-RPC error (`ase service unavailable`), and while the service
  cannot be started, all buffered and further requests are answered
  with this error at once.

- A message whose connection breaks before the service responds is sent
  once more, and a request still failing is answered with a JSON-RPC
  error (`ase service unreachable:` *reason*).

- A request whose response stream ends without its response, e.g. as
  the service vanished while processing it, is answered with a JSON-RPC
  error as well (`ase service connection lost`), as its outcome is
  unknown and hence it is not sent once more.

- On a lost or refused connection, the service is auto-started again
  and the connection is re-established, with a delay growing from 0.5
  up to 10 seconds between the attempts. As the restarted service can
  provide other tools, the tool listing is announced as changed after
  every reconnect.

- Every 30 seconds, the service is probed, and a vanished service
  triggers the same reconnect.

Inside a temporary worktree `.ase/worktree/.temp/`*id*, the bridge
connects to the service of the working copy owning the worktree. The
file-related tools, like `ase_artifact_list` and `ase_specbook_lint`,
nevertheless operate on the files of the worktree.

Under *GitHub Copilot CLI* (detected by the environment variable
`COPILOT_PLUGIN_ROOT`), the MCP server is started in the plugin
installation directory instead of the project. Hence, the bridge
defers the start of the service until the `SessionStart` hook (see
`ase-hook`(1)) recorded the working tree of the session (with id
`COPILOT_AGENT_SESSION_ID`), while it keeps answering in-process and
holding back the tool calls.

It then switches into this directory, starts or connects the service
of the project there, and forwards the held tool calls. If no working
tree is recorded within 30 seconds of the first held tool call, it
falls back to the current directory.

The service provides the `ase_*` MCP tools of the skills, e.g.,
`ase_ping`, `ase_config_get`, `ase_config_set`, `ase_config_delete`,
`ase_config_list`, `ase_state_get`, `ase_state_set`,
`ase_state_delete`, `ase_kv_get`, `ase_kv_set`, `ase_kv_delete`,
`ase_kv_clear`, `ase_kv_batch`, the `ase_task_*` tools,
`ase_artifact_list`, `ase_artifact_name`, `ase_specbook_lint`,
`ase_specbook_export`, `ase_specbook_query`, `ase_specbook_search`,
`ase_diagram`, `ase_rasterize`, `ase_worktree_path`, `ase_mint`,
`ase_text_metric`, `ase_cve`, `ase_vex`, `ase_session`, `ase_getopt`,
`ase_markdown_prepare`, `ase_timestamp`,
`ase_text_diff`, `ase_stage_diff`, `ase_stage_select`, `ase_sleep`,
`ase_compat`, `ase_component_info`, and `ase_decision_matrix`, plus the
tool `ase_alias_tuning` of the Claude Code mod, which is app-only and
hence hidden from the model under Claude Code 2.1.353 and later, as
told by the MCP handshake of the agent tool.

## OPTIONS

- \[`-h`|`--help`\]:
  Show usage information and exit.

## ENVIRONMENT

- `COPILOT_PLUGIN_ROOT`, `COPILOT_AGENT_SESSION_ID`:
  Exported by *GitHub Copilot CLI* to its MCP servers. When both are
  set (and the session id matches `[A-Za-z0-9._-]+`), the service is
  deferred until the working tree of the session is known (see
  **DESCRIPTION**).

## FILES

- `.ase/service.yaml`:
  The persisted port and bearer token of the per-project service.

- *per-user state directory*`/session/`*id*`/state.yaml`:
  The internal session state, from which the working tree (`workdir`,
  falling back to the project directory `basedir`) recorded by the
  `SessionStart` hook is read under *GitHub Copilot CLI*.

## EXIT STATUS

`0` once standard input is closed, `1` on an internal error of the
bridge itself. A service which cannot be started does not terminate
the bridge, but is retried, while its requests are answered with
JSON-RPC errors.

## EXAMPLES

```sh
# register the bridge manually as an MCP server in Claude Code
$ claude mcp add ase -- ase mcp
```

## SEE ALSO

`ase`(1), `ase-service`(1), `ase-hook`(1), `ase-setup`(1).

## AUTHOR

Dr. Ralf S. Engelschall <rse@engelschall.com>
