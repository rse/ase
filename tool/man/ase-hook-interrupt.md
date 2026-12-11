# ase-hook-interrupt(1) -- Handle the Interrupt and StopFailure Hook Events

## SYNOPSIS

`ase hook interrupt`
\[`-h`|`--help`\]
\[`-t`|`--tool` *tool*\]

## DESCRIPTION

**ase hook interrupt** handles the `Interrupt` and `StopFailure` hook
events of *Anthropic Claude Code CLI*, which the agent tool fires when
a turn of the main conversation ends by an interrupt (like pressing
`Esc`) resp. by an API error, instead of the `Stop` hook event. It is
intended to be invoked by the agent tool internally as a configured
hook handler only, and not directly by end users.

The handler reads and discards the event payload on standard input
and, when running inside a *tmux* pane, sets the per-pane user option
`@ase_agent_status` to `⏸` (ready), so a *tmux* status line no longer
shows the agent as busy after such an ended turn. It writes nothing to
standard output.

## OPTIONS

- \[`-h`|`--help`\]:
  Show usage information and exit.

- \[`-t`|`--tool` *tool*\]:
  The agent tool which fires the event: `claude`, `copilot`, or
  `codex`. Default: `$ASE_TOOL`, else `claude`.

## ENVIRONMENT

- `TMUX`, `TMUX_PANE`:
  The *tmux* pane whose user option `@ase_agent_status` is set (only if
  both are set and non-empty).

- `ASE_TOOL`:
  The default of `--tool`.

## EXIT STATUS

Exits with status `0`, unless `--tool` is invalid (status `1`).

## SEE ALSO

`ase`(1), `ase-hook`(1), `ase-hook-stop`(1),
`ase-hook-user-prompt-submit`(1), `tmux`(1).

## AUTHOR

Dr. Ralf S. Engelschall <rse@engelschall.com>
