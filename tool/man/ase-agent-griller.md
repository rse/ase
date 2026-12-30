# ase-agent-griller(1) -- Plan Grilling Agent

## SYNOPSIS

`ase agent griller start`
\[`-n`|`--name` *name*\]
\[`-t`|`--tool` `claude`|`copilot`|`codex`\]
\[`-p`|`--parallel` *num*\]
\[`-T`|`--timeout` *duration*\]
\[`-B`|`--budget` *usd*\]
\[`-o`|`--one-shot`\]
\[`--agent-relay` *url*\]
\[`-C`|`--cwd` *dir*\]
\[`-m`|`--mode` `grill`|`auto`\]
\[`-M`|`--model` *model*\]
\[`--advisor` *model*\]
\[`--`*group*`-`*item* *value* \[...\]\]
\[`-f`|`--foreground`\]

`ase agent griller status`
\[`-n`|`--name` *name*\]

`ase agent griller log`
\[`-f`|`--follow`\]
\[`-n`|`--lines` *n*\]
\[`--name` *name*\]

`ase agent griller stop`
\[`-n`|`--name` *name*\]

`ase agent griller restart`
\[*options of* `start`\]

## DESCRIPTION

**ase agent griller** grills the plans of tasks in the `Planning` phase
of the `enterprise` task lifecycle model (refused for any other model)
with grounded and automatically chosen answers. It runs in one of two
modes (see `--mode`).

In the mode `grill` (the default), a plan is grilled only on the
explicit request of a human. Hence, the griller claims only the tasks in
the state `DRAFTED` whose `Assignee:` frontmatter key already is its
agent name (default: `griller`), i.e., which a human assigned to the
griller. Such a task is claimed immediately, without waiting for its
`After:` predecessors (and, for an explicit epic, its group members),
except for a predecessor still being processed by a griller or a
cancelled `After:` predecessor.

The griller moves each claimed task into `PLANNING`, tags it with
`ase-agent-griller:active`, and grills its plan via the skill
invocation `ase-task-grill --ground --auto --rounds 3 --until MUST
--diff --next DONE` *id*, i.e., grounded in the project artifacts and
the Internet/Web, with the recommended answers chosen automatically, in
up to three rounds, stopping early once all points of severity `MUST`
are clear, and with the resulting plan changes shown in the log. The
processing succeeds if the agent tool succeeded and the skill reported
no error, which includes an already grilled plan without open `[?]`
points, left untouched by the skill. Afterwards, on success as well as
on failure, the griller puts the task back into `DRAFTED`, removes its
tag, and unassigns it. As the task is no longer assigned to the
griller, it is not claimed again, while assigning it to the griller
again requests another grilling of its still open points.

In the mode `auto`, the griller instead claims every task in the state
`PLANNED` which is unassigned or assigned to it, whose plan is not
empty, and which does not carry the tag `grilled:specification` yet. It
grills the plan in the same way and puts the task back into `PLANNED`,
unassigned. The processing succeeds only if the plan carries this tag
afterwards. Otherwise, the task is tagged with `ase-agent-griller`, so
it is not claimed again (removing this tag requests another grilling).
To let the estimator and the implementer wait for the grilling, start
both with `--tag-require grilled:specification`. Otherwise, a plan can be
estimated twice, as the grilling changes it (see `ase-agent-estimator`(1)
and `ase-agent-implementer`(1)).

On an interrupt, a task being processed is put back, untagged and with
its previous assignee, into its previous state. The griller works in the
project root only, so it neither requires a Git working copy nor `git`,
and it accepts no `--repo` and `--tempdir`. See `ase-agent`(1) for the
common mechanics of all agents.

## OPTIONS

- \[`-h`|`--help`\]: Show usage information of `ase agent griller` (or
  of the given sub-command) only.

All other options belong to the sub-commands (see **COMMANDS**).

## COMMANDS

- `ase agent griller start` \[*options*\]: Start the griller agent in
  the background, logging into `.ase/agent/`*name*`.log`. The agent is
  validated and initialized (e.g., its agent tool is looked up and the
  task lifecycle model is checked) before the command returns (waiting
  up to 30 seconds), so a failing agent is reported together with the
  tail of its log. An agent of the same name already running is left
  alone. The options are:

    - \[`-n`|`--name` *name*\]: The name of the agent (default:
      `griller`): up to 64 letters, digits, underscores, and dashes,
      starting with a letter or digit, other than the name of another
      agent kind, `relay`, or `fleet`.

      It names the agent in its log lines (also in the shared processing
      log attachment `agent`), the `Assignee:` of the tasks it
      processes, and its process files `.ase/agent/`*name*`.yaml` and
      `.ase/agent/`*name*`.log`. Agents of the kind `griller` under
      different names form a pool, competing for the same tasks, but each
      claims only the tasks explicitly assigned to its own name.

    - \[`-t`|`--tool` *tool*\]: The headless agent tool processing the
      tasks: `claude` (*Anthropic Claude Code CLI*), `copilot` (*GitHub
      Copilot CLI*), or `codex` (*OpenAI Codex CLI*) (default:
      `$ASE_TOOL`, else `claude`). Its command has to be found in
      `$PATH`.

    - \[`-p`|`--parallel` *num*\]: The maximum number of tasks processed
      in parallel by this agent (default: `1`), a positive integer.

    - \[`-T`|`--timeout` *duration*\]: The maximum duration of
      processing a task (the run of the agent tool), as *number* *unit*
      (without a space) with *unit* `s` (seconds), `m` (minutes), or `h`
      (hours) (default: `60m`). A processing exceeding it is aborted and
      counts as failed.

    - \[`-B`|`--budget` *usd*\]: The maximum costs of processing a task
      (the run of the agent tool) in USD, as a positive number, or `none`
      resp. `0` for no cost cap (default: `20`), passed to the agent tool
      as its native cost cap, i.e., as
      `--max-budget-usd` to `claude` resp. as `--max-ai-credits` (of
      $0.01 each, at least `0.30` USD) to `copilot`. A processing
      exhausting it is aborted and counts as failed. It is a soft cap, as
      the agent tool checks it only after each model response. It is
      unsupported by `codex`, where a given budget is refused and the
      default one is ignored.

    - \[`-o`|`--one-shot`\]: Terminate the agent, instead of observing
      for further tasks, once a check of the task store finds no
      dispatchable task while the agent processes no task anymore --
      intended for CI contexts like GitHub Actions, and not allowed in a
      fleet. A task still waiting for its predecessors at that time is
      left for a later run. A check of the task store failing three
      times in a row then terminates the agent with a non-zero exit
      status (instead of being retried endlessly after a growing delay).

    - \[`--agent-relay` *url*\]: The agent relay to pass the live
      presence of the agent to, as `ase://`*addr*`:`*port*\[`/`*token*\]
      resp. `ases://`*addr*`:`*port*\[`/`*token*\]\[`?insecure`\] for
      HTTPS (default: the configured `project.relay.url`, else none).
      See **AGENT RELAY** in `ase-agent`(1).

    - \[`-C`|`--cwd` *dir*\]: The directory to run the agent tool in, i.e.,
      its Git top-level, else *dir* itself (default: the project root),
      while the agent itself keeps its project context. Requires a task
      store not located in the project (i.e., not a local `ase:`*path*
      one). See **WORKING COPY, CLONES, AND WORKTREES** in `ase-agent`(1).

    - \[`-m`|`--mode` *mode*\]: The mode of the agent (default:
      `grill`): `grill` grills the `DRAFTED` tasks assigned to the
      griller, while `auto` grills every not yet grilled `PLANNED` task
      automatically. An invalid mode is an error.

    - \[`--title` *text*\]: The one-line title of the operation of the
      agent (at most 80 characters), shown on the task boards. Built-in:
      `Grill the plans of assigned tasks`, resp. `Grill the plans of not
      yet grilled planned tasks` in the mode `auto`.

    - \[`--description` *text*\]: The brief description of the operation
      of the agent (about 3-6 lines, at most 600 characters, with its
      whitespace collapsed), shown on the task boards. Built-in: a
      description of the operation.

    - \[`--type` `phase`|`request`\]: The processing type: `phase`
      claims the tasks by their lifecycle status, `request` processes
      the prompt requests attached to the tasks. Generic default:
      `phase`. Built-in: `phase`.

    - \[`--workdir` *kind*\]: The working directory of the agent tool:
      `project`, `source`, `changeset`, `changeset-read`, or `target`.
      Generic default: `project`. Built-in: `project`.

    - \[`--lifecycle` *model*\]: A supported task lifecycle model
      (`solo`, `team`, or `enterprise`, repeatable). Generic default:
      every model containing all given states, resp. all models for
      `request` and with `--unclaimed`. Built-in: `enterprise`.

    - \[`--serial`\]: Process the tasks serially only, ignoring
      `--parallel`. Built-in: not set.

    - \[`--unclaimed`\]: Process the tasks of the incoming states
      without claiming them, independent of their assignee and
      predecessors, and without ever changing their status and assignee
      (`phase` only). Built-in: not set. Not allowed, as the griller
      claims the tasks into its activity state.

    - \[`-M`|`--model` *model*\]: The model of the agent tool: a model
      for all tasks, or comma-separated *size*`=`*model* pairs per
      `Effort:` size (`XS`, `S`, `M`, `L`, `XL`, or `*` for all other
      tasks), see `ase-agent-adhoc`(1). Generic default: the default
      model of the agent tool. Built-in: none.

    - \[`--advisor` *model*\]: The advisor model of the agent tool
      (unsupported by `copilot` and `codex`): a model for all tasks, or
      comma-separated *size*`=`*model* pairs per `Effort:` size, like
      for `--model`, see `ase-agent-adhoc`(1). Generic default: the
      advisor model configured in the agent tool, if any. Built-in:
      none.

    - \[`--params` *name*`=`*value*\]: The value of a parameter
      declared by the definition (repeatable). Built-in: none declared.

    - \[`--state-incoming` *state*\]: A state of the tasks to claim
      (mandatory for `phase`, repeatable with `--unclaimed` or
      `--state-activity` only). Built-in: `DRAFTED`, resp. `PLANNED` in
      the mode `auto`.

    - \[`--state-activity` *state*\]: The state of a task during its
      processing. Generic default: the incoming state. Built-in:
      `PLANNING`.

    - \[`--state-success` *state*\]: The target state on success, or
      `previous` for the incoming state of the claim. Generic default:
      the incoming state. Built-in: `DRAFTED`, resp. `PLANNED` in the
      mode `auto`.

    - \[`--state-failure` *state*\]: The target state on failure, or
      `previous` for the incoming state of the claim. Generic default:
      the incoming state. Built-in: `DRAFTED`, resp. `PLANNED` in the
      mode `auto`.

    - \[`--state-phase` *state*\]: The phase success state, into which
      the skill itself can move a task. Generic default: the success
      state, resp. the activity state for a `previous` success state.
      Built-in: not set.

    - \[`--state-passed` *state*\]: The first state from which on a task
      has passed the phase for its `After:` successors. Generic default:
      the phase success state. Built-in: not set (hence in the mode
      `grill` `DRAFTED`, the first state, so the predecessors impose no
      gate).

    - \[`--state-verdict` *VERDICT*`=`*state*\]: The target state per
      verdict (repeatable). Built-in: not set.

    - \[`--tag-name` *tag*\]: The tag of the processed tasks
      (`ase-agent-`*word*). Generic default: `ase-agent-`*name*, resp.
      for `request` always `ase-agent-`*request-name*. Built-in: not set.

    - \[`--tag-success` *tag*\]: The tag on success: *tag-name*,
      *tag-name*`:`*value*, or `none` (`phase` only). Generic default:
      *tag-name*. Built-in: `none`.

    - \[`--tag-failure` *tag*\]: The tag on failure: *tag-name*,
      *tag-name*`:`*value*, or `none` (`phase` only). Generic default:
      *tag-name*. Built-in: `none`, resp. not set in the mode `auto`.

    - \[`--tag-require` *tag*\]: A tag a claimable task has to carry
      (repeatable). Built-in: not set.

    - \[`--tag-exclude` *tag*\]: A tag a claimable task must not carry
      (repeatable). Built-in: not set.

    - \[`--tag-retry`\]: A shorthand for `--tag-failure none`, so a
      failed task is claimed again after a growing delay (`phase` only).
      Built-in: not set.

    - \[`--assign-name` *who*\]: The assignee under which the tasks are
      claimed, held, recognized, and released, and which names the
      agent-owned worktrees. Generic default: the agent name. Built-in:
      not set.

    - \[`--assign-required`\]: Claim only the tasks explicitly assigned
      to *who* of `--assign-name` (`phase` only). Built-in: enabled,
      resp. not set in the mode `auto`.

    - \[`--assign-success` *who*\]: The assignee of a task after its
      successful processing: a name, `none`, or `previous`. Generic
      default: `none` for `phase`, `previous` for `request`. Built-in:
      not set.

    - \[`--assign-failure` *who*\]: The assignee of a task after its
      failed processing: a name, `none`, or `previous`. Generic default:
      `none` for `phase`, `previous` for `request`. Built-in: not set.

    - \[`--request-name` *name*\]: The name of the processed requests
      (`request` only). Generic default: the agent name. Built-in: not
      set. Not allowed, as the griller is of type `phase`.

    - \[`--request-done` *word*\]: The word naming a processed task in
      the log lines (`request` only). Generic default: `processed`.
      Built-in: not set. Not allowed, as the griller is of type `phase`.

    - \[`--prompt-skill` *name*\]: The skill to invoke (mutually
      exclusive with `--prompt-text` and `--prompt-file`). Built-in:
      `ase-task-grill`.

    - \[`--prompt-args` *template*\]: The argument template of the
      skill. Generic default: `{id}` for `phase`, `{id}: {prompt}` for
      `request`. Built-in: `--ground --auto --rounds 3 --until MUST
      --diff --next DONE {id}`.

    - \[`--prompt-text` *template*\]: The prompt text template to invoke
      instead of a skill. Built-in: not set.

    - \[`--prompt-file` *file*\]: The file with the prompt text template
      to invoke instead of a skill. Built-in: not set.

    - \[`--followup-skill` *name*\]: The skill to invoke as a follow-up
      prompt after a successful prompt, starting a new follow-up
      (repeatable). Built-in: not set.

    - \[`--followup-args` *template*\]: The argument template of the
      skill of the current follow-up. Built-in: not set.

    - \[`--followup-text` *template*\]: The prompt text template to
      invoke as a follow-up prompt instead of a skill (repeatable).
      Built-in: not set.

    - \[`--followup-file` *file*\]: The file with the prompt text
      template to invoke as a follow-up prompt instead of a skill
      (repeatable). Built-in: not set.

    - \[`--followup-session` *session*\]: The session of the current
      follow-up: `fresh` or `resume`. Generic default: `fresh`.
      Built-in: not set.

    - \[`--followup-when` *template*\]: A condition of the current
      follow-up (repeatable). Built-in: not set.

    - \[`--prepare-run` *cmd*\]: A shell command run in the working
      directory before the prompt (repeatable). Built-in: not set.

    - \[`--success-criterion` *criterion*\]: A success criterion:
      `exit`, `clean`, `changed`, `verdict`, `attachment`, or `status`
      (repeatable). Generic default: `exit` and `clean` for `phase`,
      `clean` and `changed` for `request`. Built-in: `exit` and `clean`.

    - \[`--success-match` *regex*\]: A regular expression an output line
      has to match (repeatable). Built-in: not set.

    - \[`--verdict-label` *label*\]: The label after which the verdict
      is given in the output. Built-in: not set.

    - \[`--verdict-allow` *VERDICT*\]: An accepted verdict (repeatable).
      Generic default: the verdicts of `--state-verdict`, else any.
      Built-in: not set.

    - \[`--attach-output` *kind*\]: The kind of the attachment storing
      the output lines of the prompt. Built-in: not set.

    - \[`--attach-expect` *spec*\]: The attachment
      \[*mime-type*`;`\]*kind* to be created or changed by the
      processing for the success criterion `attachment`. Built-in: not
      set.

    - \[`--attach-skip` *spec*\]: The attachment
      \[*mime-type*`;`\]*kind* leaving a task unclaimed (`phase` only).
      Built-in: not set.

    - \[`--attach-changeset` *kind*\]: The kind of the attachment
      `text/x-diff;`*kind* storing the change set snapshot of the task
      (with `--workdir changeset` or `target` only). Built-in: not set.

    - \[`--finish-commit`\]: Commit the work onto a `branch:` changeset
      and publish it (with `--workdir changeset` only). Built-in: not
      set. Not allowed, as the griller works in the project root.

    - \[`--finish-success` *cmd*\]: A shell command run in the working
      directory after a successful processing. Built-in: not set.

    - \[`--finish-failure` *cmd*\]: A shell command run in the working
      directory after a failed processing. Built-in: not set.

    - \[`-f`|`--foreground`\]: Run the agent in the current process
      instead, logging to the terminal, until it is interrupted (e.g.,
      via `CTRL+C`) or stopped, where an agent of the same name already
      running is an error.

    - \[`-h`|`--help`\]: Show the usage information of the sub-command
      only.

  The options `--`*group*`-`*item* above override the built-in
  definition of the agent (where an option also replaces its mutually
  exclusive alternatives, e.g., `--prompt-text` replaces the skill of
  `--prompt-skill`), while the agent keeps the identity of its kind (its
  runs, its presence, and its agent-owned worktrees are named after
  `griller`). See `ase-agent-adhoc`(1) for their full semantics.

- `ase agent griller status` \[`-n`|`--name` *name*\]: Report whether
  the griller agent of the name *name* (default: `griller`) is
  running, as `agent` *name*`: running (pid` *pid*`)` resp. `agent`
  *name*`: not running` (exit status 1).

- `ase agent griller log` \[`-f`|`--follow`\] \[`-n`|`--lines` *n*\]
  \[`--name` *name*\]: Show the log `.ase/agent/`*name*`.log` of the
  griller agent of the name *name* (default: `griller`) run in the
  background, where an agent of a fleet logs into the log of the fleet
  instead (see `ase-agent-fleet`(1)). Without a log file, an
  informational message is shown only. The options are:

    - \[`-f`|`--follow`\]: Show the last *n* lines (default: 10) and
      then follow all newly appended lines, in the style of `tail -f`,
      until interrupted.

    - \[`-n`|`--lines` *n*\]: Show the last *n* lines only (default:
      all, or 10 with `--follow`).

    - \[`--name` *name*\]: The name of the agent (default: `griller`),
      given in its long form only, as `-n` is the short form of
      `--lines`.

- `ase agent griller stop` \[`-n`|`--name` *name*\]: Stop the griller
  agent of the name *name* (default: `griller`) by `SIGTERM`, waiting
  (up to 5 minutes) until it aborted its running processings and put
  their tasks back. An agent not running is reported informationally
  only.

- `ase agent griller restart` \[*options of* `start`\]: Restart the
  griller agent of the name *name* of `--name` (default: `griller`):
  stop it like `ase agent griller stop` and then start it like
  `ase agent griller start` with the given options (so the options of
  the stopped agent are not carried over), exiting like `start`.

## ENVIRONMENT

- `ASE_TOOL`: The default agent tool of `--tool` (default: `claude`).

- `ASE_AGENT_RELAY_TOKEN`: The bearer token of the agent relay, if not
  embedded in the URL of `--agent-relay` resp. `project.relay.url`.

- `ASE_HEADLESS`: Set to `true` for the agent tool processes spawned by
  the agent.

## FILES

- `.ase/agent/`*name*`.yaml`: The process state (kind, process id, and
  process start time) of the agent, existing while it runs.

- `.ase/agent/`*name*`.log`: The log of the agent run in the background.

- *per-user state
  directory*`/agent-griller/`*store-hash*`/`*run-id*`.lock` and `.json`:
  The run lock and the run record of each griller agent process, used
  to recover the tasks of terminated agent processes (see **INTERRUPTS
  AND RECOVERY** in `ase-agent`(1)).

## EXIT STATUS

`ase agent griller start` exits with status `0` once the agent started
(or was already running), resp. once a foreground agent terminated
regularly, and with status `1` on any error (e.g., an invalid option, a
task lifecycle model other than `enterprise`, or a missing agent tool).
`ase agent griller status` exits with status `1` if the agent is not
running.

## EXAMPLES

```sh
# start the griller, grilling the plans of the tasks assigned to it
$ ase agent griller start

# request the grilling of a drafted task by assigning it to the griller
$ ase task assign FOO-42 griller

# grill every planned task before its implementation
$ ase agent griller start --mode auto
$ ase agent estimator start --tag-require grilled:specification
$ ase agent implementer start --tag-require grilled:specification
```

## SEE ALSO

`ase`(1), `ase-agent`(1), `ase-agent-rebooter`(1),
`ase-agent-condenser`(1), `ase-agent-linter`(1), `ase-agent-researcher`(1),
`ase-agent-implementer`(1), `ase-agent-qualifier`(1),
`ase-agent-integrator`(1), `ase-agent-editor`(1), `ase-agent-estimator`(1),
`ase-agent-adhoc`(1), `ase-agent-fleet`(1), `ase-agent-relay`(1),
`ase-task`(1), `ase-task-board`(1).

## AUTHOR

Dr. Ralf S. Engelschall <rse@engelschall.com>

