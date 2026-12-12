
## About

**Agentic Software Engineering (ASE)** is the opinionated companion
tooling of *Dr. Ralf S. Engelschall* for combining Agentic AI Coding with
Software Engineering in tools like *Anthropic Claude Code CLI*. **ASE**
consists of an agent tool plugin (hooks, skills, sub-agents, meta files),
a Command-Line Interface (CLI) tool, and a per-project background service
bridged into the agent tool as a Model-Context-Protocol (MCP) server.

The primary target agent tool is *Anthropic Claude Code CLI*; *GitHub
Copilot CLI* and *OpenAI Codex CLI* are secondary targets, selected via
`ASE_TOOL=copilot` resp. `ASE_TOOL=codex` or the `--tool` CLI option.

## Repository Layout

**ASE** ships three deliverables from one repository:

-   `plugin/`: the agent tool plugin

    -   `plugin/skills/ase-xxx-xxx/`: the 65 skills, each with a `SKILL.md`
        (agent instructions) and a `help.md` (Unix-style manual page), plus
        optional skill-specific files (like `ase-help-intent/data.md`, the
        concatenation of all `help.md` files, generated at build-time, or
        `ase-help-skill/catalog.md`, the grouped catalog of all skills);
        the `help.md` files document only the user-facing skill surface
        (purpose, options, arguments, and usage examples), *not* the
        internals of the skills (the workflow steps of `SKILL.md`, the
        leveraged sub-agents, meta files, and MCP tools, and their
        interplay), so consult the `SKILL.md` and its referenced files for
        the latter and never add implementation details to the `help.md`
        files

    -   `plugin/agents/`: the sub-agent definitions leveraged by the skills

    -   `plugin/meta/`: the shared meta files, exposed to skills via
        `ase util meta <name>`: the constitution, tenets, persona, dialog,
        control flow, getopt, and skill output conventions
        (`ase-{constitution,tenets,persona,dialog,control,getopt,skill}.md`),
        the common steps shared by groups of skills (`ase-common-*.md`),
        and the artifact formats
        (`ase-format-{meta,task,spec,changelog,agents}.md`), where the
        specification format `ase-format-spec.md` includes the SpecBook
        models and formats description `ase-format-specbook.md` and the
        standard SpecBook schema configuration `ase-format-specbook.yaml`,
        both generated at build-time by *SpecBook* (`@rse/specbook`)

    -   `plugin/hooks/`: the per-agent-tool hook wiring
        (`hooks.json`, `hooks-copilot.json`, `hooks-codex.json`)

    -   `plugin/output-styles/`: the output style `ase-terse`

    -   `plugin/mods/`: the Claude Code function hooks module ("mod"),
        type-checked against the downloaded `claude-code.d.ts`:
        `ase-mods.ts` for the hooking infrastructure (the only module
        loaded by the engine, registering the hooks, dispatching them
        into the other modules, and binding the engine services for
        them), `ase-mods-common.ts` for the shared parts (Markdown table
        rows, styled characters, Markdown conversion, wrapping, framing,
        and the contract, keys, geometry, and drawing of the master/detail
        view in the band above the prompt), `ase-mods-task-grill.ts` for
        re-rendering the grilling tables of ASE (with the `★` marker rendered
        in red and the `⚑` marker in blue, the details of the questions
        and answers, prefixed with a bold `WHAT:`, and the
        rationales of the `★` recommendation, prefixed with a bold
        `WHY ★:` resp. `WHY NOT ★:`, provided by the skills through the tool
        `ase_mods_grill_details` registered by the module, revealed in a
        card while hovering over a question resp. an answer), `ase-mods-meta-evaluate.ts`
        for re-rendering the decision matrices of `ase-meta-evaluate`
        (with the best alternative in blue and the criteria rows sortable
        by clicking the header cells), `ase-mods-help-find.ts`
        for the intent help (a prompt, other than a skill command,
        suffixed with a blank and `!!` matched against the help of all
        skills, with the proposed commands in the band above the prompt,
        and closed by `!!` again),
        `ase-mods-help-compose.ts` for the synopsis form (a skill command,
        bare or with its typed options and arguments, suffixed with `!!`
        composed resp. edited through a form of its SYNOPSIS in the band
        above the prompt, and applied by `!!` again),
        `ase-mods-help-show.ts` for the manual band (a skill command,
        bare or with its typed options and arguments, suffixed with a
        blank and `//` toggling the entire manual page of the skill in
        the band above the prompt, while the command is typed on, until
        the synopsis form opens), `ase-mods-help-browse.ts` for the
        manpage browser (a prompt of just `//`, or of a free text
        suffixed with a blank and `//`, browsing the manual pages of all
        skills, filtered by a fuzzy search initially of the free text, in
        the band above the prompt, with RETURN taking over the command of
        the selected skill), and `ase-mods-help-hint.ts` for the hint band
        (a prompt starting with a skill command showing the entire argument
        hint of the skill, wrapped over multiple lines, and its option
        aliases and option defaults of `ase alias`, taken from the MCP tool
        `ase_alias_tuning`, in the band above
        the prompt, instead of the truncated one-line argument hint of
        Claude Code, which is dropped for the skills),
        `ase-mods-task-edit.ts` for the task band (the task of
        `ase-task-edit --interactive`, signaled through a tool registered by
        the module, rendered in the band above the prompt and following
        all changes of the task, with the last change shown as a unified diff
        with line numbers (removed by a `##` at the prompt), until a next
        step of the skill is submitted, and kept with the conversation, so
        a resume, a fork, a rewind, and a compaction bring it back),
        `ase-mods-cache.ts` for the
        cache controller of the own session (the state of the prompt cache in a
        label of the footer, a SOFT auto-warm of a big idle cache by a few forked
        pings, the last one recapping the session (goal, open point, and next step)
        for the band, a HARD auto-warm on request for some hours, through the band or
        the command `/ase-mods-auto-warm` registered by the module, the escalation of a
        cooling resp. cold cache in the band above the prompt (and of a cooling one
        by a native notification), and asking before a prompt is sent into a big
        cold cache, configured by `agent.cache.*`, with the TTL, expiry, and miss
        causes taken from the prompt cache figures of Claude Code),
        `ase-mods-render-image.ts` for
        the image and diagram rendering (an SVG/PNG/GIF/JPEG image of the
        tool `ase_mods_render_image`, resp. a Mermaid or D2 diagram of the tool
        `ase_mods_diagram`, rendered into SVG by the MCP tool `ase_diagram`
        and used by the skills instead of the ASCII diagrams of the
        `ase-meta-diagram` sub-agent, both tools registered by the module,
        rasterized by the MCP tool `ase_rasterize`, fitted into the terminal
        width, and shown below the row of the tool call, where on terminals
        without inline images an image is shown as Unicode half-block text
        art, while `ase_mods_diagram` is not provided, so diagrams stay ASCII),
        `ase-mods-render-thumbnail.ts` for the thumbnail rendering (the images
        pasted into the prompt, referenced by their `[Image #<n>]` tags, taken
        from the image cache of the session, rasterized by the MCP tool
        `ase_rasterize`, and shown as a row of thumbnails in the band above the
        prompt, the one at the cursor resp. under the pointer twice as large,
        only on terminals with inline images, derived from
        `claude-image-view`),
        `ase-mods-render-table.ts` for the table rendering (the Markdown
        tables of a reply, which Claude Code draws vertically for a too narrow
        terminal, redrawn as records with aligned keys and hanging-indented
        values, while the grid tables stay the ones of Claude Code),
        `ase-mods-render-refs.ts` for the reference rendering (the URLs and
        the references of existing local files, bare or with a line or a line
        range (jumping to its first line), in the
        replies and in the outputs of `Bash` redrawn as links, whose press
        in the fullscreen terminal runs the command of `agent.open.url`,
        `agent.open.file`, resp. `agent.open.line`, defaulting to `ase util open`,
        where `agent.open.file` set to `native` leaves the files unlinked to the
        own file viewer of Claude Code),
        and `ase-mods-turn-adjust.ts` for the turn adjusting (the turn of a
        prompt prefixed with `__` run on Haiku, with `$$` on Fable, resp. with
        `++` at maximum resp. with `--` at low effort, the prefix followed by a
        blank and stripped, the subagents of the turn included, with the prefix
        highlighted, the adjustment named in the hint line and the spinner,
        and the answering model resp. effort named under the answer, derived from
        `use-haiku` and `think-hard` of `midudev/better-claude`)

    -   `plugin/types/ase.d.ts`: the contract of the function hooks module
        (named by `types` of `plugin/.claude-plugin/plugin.json`), declaring
        its state values kept by the engine, like the task band

    -   `plugin/.claude-plugin/`, `plugin/.codex-plugin/`,
        `plugin/.github/plugin/`: the per-agent-tool plugin manifests

-   `tool/`: the `@rse/ase` CLI

    -   `tool/src/ase.ts`: the entry point, wiring all top-level commands

    -   `tool/src/ase-<command>.ts`: one module per CLI command resp.
        command group: `setup`, `config`, `alias`, `service`, `mcp`, `hook`,
        `statusline`, `task`, `task-board`, `task-chat`, `chat`, `agent`,
        `artifact`, `spec`, `man`, `util`, and
        `util-{meta,diagram,worktree,mint,metric,rasterize,compat,cve,vex,session,open}`

    -   `tool/src/ase-chat-core.ts`: the chat of `ase chat` and `ase task
        chat` (the interactive agent tool invocation, and the named sessions
        of each agent tool, for Codex created upfront through its app
        server, and the run of a detachable chat in a pseudo-terminal
        session of the service), where `task-chat` uses the named sessions
        `task:<id>` (and the task boards also start the board chats in the
        sessions `board:<name>`), and `tool/src/ase-chat-buttons.ts`:
        the buttons of the bar above the terminal of a task or board chat, sending
        keystrokes, and `tool/src/ase-chat-colors.ts`: the colors of the
        terminal of a task or board chat, quantized onto a toned palette (on
        `quantone`), both shared by the web board client and the terminal
        board

    -   `tool/src/ase-pty-*.ts`: the detachable pseudo-terminal sessions
        of the service: `pty-process` for the sessions of arbitrary programs
        with arbitrary environments (on the optional dependency
        `node-pty`), `pty-server` for their HTTP and WebSocket binding
        in the service, `pty-client` for the client of the service,
        attaching the terminal to a session, optionally with a button bar
        on its top row (the program getting one row less), resp. a stream
        to a session for an own terminal emulator, and `pty-term` for the
        terminal emulated for such a stream (on `@xterm/headless`)

    -   `tool/src/ase-alias-core.ts`: the skill command aliases of
        `ase alias` (loading, merging, and modifying the alias files of
        the user and the project, resolving the full aliases, and
        synchronizing their shim skills), applied by the option parser
        `service-getopt` and the session start hook

    -   `tool/src/ase-lib-*.ts`: the generic library modules (`lib-log`,
        `lib-stdio`, `lib-table`, `lib-ignore`, `lib-version`, `lib-hash`,
        `lib-color` for the confining of the SVG colors to a palette,
        `lib-fetch` for the HTTP requests through an `undici` dispatcher,
        `lib-daemon-cli` for the start/status/log/stop/restart CLI commands of all
        background processes (servers, agents, and the agent fleet), and
        `lib-server-cli` and `lib-server-bind` for the CLI commands and the
        HTTP binding of the task store and agent relay servers)

    -   `tool/src/ase-setup-*.ts`: the parts of `ase setup`
        (`setup-common` for the shared types and sub-process runner,
        `setup-mcp` for the MCP server registry, and `setup-settings` for
        the statusline and output style settings)

    -   `tool/src/ase-man-*.ts`: the parts of `ase man` (`man-catalog`
        for the catalog of the manual pages of all commands and skills,
        `man-render` for their Markdown rendering, including the Shiki
        syntax highlighting of the code blocks, and `man-tui` for the
        interactive, full-screen manual page browser)

    -   `tool/src/ase-config-*.ts`: the parts of `ase config`
        (`config-scope` for the scope chain and directory resolution,
        `config-schema` for the schema, presets, write policies, and key
        descriptions, `config-core` for the layered `Config` class and the
        internal session state, and `config-tui` for the interactive,
        full-screen configuration editor of `ase config edit`)

    -   `tool/src/ase-service-*.ts`: the MCP-only tool modules of the
        service (`service-{kv,getopt,markdown,skills,sleep,state,timestamp,diff,stage}`)
        and its AI usage accounting (`service-otel` for the usage windows
        of the task assignments and their bookings onto the usage
        attachments of the tasks, `service-otel-ingress` for the OTLP
        decoding and the OTLP ingress, and `service-otel-common` for the
        telemetry configuration, the telemetry state file, and the
        requests to the project services)

    -   `tool/src/ase-spec-worker.ts`: the worker thread entry point, running
        the SpecBook lint and export of the MCP tools `ase_specbook_{lint,export}`
        off the event loop of the service

    -   `tool/src/ase-util-rasterize-worker.ts`: the persistent worker thread
        entry point, running the rasterizing of the MCP tool `ase_rasterize`
        off the event loop of the service

    -   `tool/src/ase-task-*.ts`: the task functionality, where `ase-task.ts`
        itself (the class `Task`) only forwards the task plan operations to
        the task store selected by `project.task.store.url`, through the
        local or remote task store clients of `task-store-client`
        (see `docs/task-api.md`):

        -   `task-cli` for the `ase task` CLI, `task-mcp` for the
            `ase_task_*` MCP tools, and `task-store-connect` for the
            project root, the task store specification of the
            configuration, and the creation of the task store client

        -   `task-format` for the textual task format codec and the
            lifecycle models, and `task-request` for the codec of the agent
            requests attached to tasks, like the edit requests of the task
            boards, with `task-request-name` for the validation of the
            request names (free of dependencies, shared with the web board
            client)

        -   the task store: `task-store-server-cli` for the `ase task store`
            CLI wrapper, `task-store-core` for the transport-agnostic REST
            API functionality, `task-store-server-bind` for its HTTP and
            WebSocket binding, `task-store-plugin-api` for the storage
            plugin contract, `task-store-plugin-delegate` for the plugin
            loader and the locking storage delegate, the built-in storage
            plugins `task-store-plugin-{ase,github,gitlab,gitea}` (file-based
            resp. GitHub, GitLab, and Gitea Issues), and `task-store-issues`
            for the common parts of all issue tracker storage plugins

        -   the task board: `task-board` for the `ase task board` CLI
            command, `task-board-{core,graph,flow,filter,stats,diff}` for its
            model (where `flow` is the agent graph along the lifecycle model,
            and `diff` the diff of the last change of a task plan),
            `task-board-tui` (split into
            `task-board-tui-{model,hooks,state,control,view,popup,style,term}`, where
            `model` holds the pure types and helpers, `hooks` the sub-hooks,
            `state` the central state hook, and `term` the chat pane, an
            emulated terminal of the task chat (resp. of a board chat of the
            chats view) in a pseudo-terminal session of the service, and the
            editor pane, the task plan editor of `@rse/ink-editor`) for the
            terminal UI, accessing the task store and the agent relay, and
            starting the task and board chats, exclusively
            through the board API of the service via `task-board-client`
            (like the web board), and
            `task-board-web-server` for the board API and the browser UI,
            served by the service, with its client in
            `ase-task-board-web-client.{html,ts,vue,styl}`, a Vue
            application bundled by Vite, whose root component is split
            into the modules `task-board-web-client-{model,editor,chat,control}`
            (shared state and service access, task plan editor, task and
            board chats with their lazily loaded terminal emulator, and
            actions and key dispatching) and the components
            `task-board-web-client-{lanes,graph,flow,agents,stats,chats,dialog,popup,title,chat}`,
            and whose stylesheet imports the styles of the other views
            and of the task dialog, its popups, and its chat from
            `task-board-web-client-{views,dialog,chat}.styl`

        -   the task chat: `task-chat` for the `ase task chat` CLI
            command, a thin layer over the chat of `chat-core`

    -   `tool/src/ase-agent-*.ts`: the parts of `ase agent`:

        -   `agent-runtime` for the runtime base of all agents,
            `agent-runtime-task` for the task types and helpers of the agents,
            `agent-runtime-workspace` for the Git workspace of an agent (its
            working copy, the temporary clone of `--repo`, and the working
            directories and held Git resources of the processed tasks),
            `agent-runtime-tool` for the headless agent tool invocation
            and the decoding of its output, `agent-runtime-exec` for the
            processes, temporary directories, jobs, and Git operations,
            `agent-runtime-claim` for the run locks and task claims of the
            crash recovery, `agent-runtime-{phase,request}` for the runtime bases of the
            phase resp. request agents, `agent-runtime-defined` for the
            functionality shared by the agents of a definition (hook context,
            job preparing and finishing, success criteria, and settling),
            `agent-runtime-delegate` for the phase and request agents of a
            definition, and `agent-runtime-engine` for the engine facades
            running every agent of a definition: the built-in agents, the
            agents of the definition kinds, and the `adhoc` agent

        -   `agent-definition-api` for the public, self-contained types of
            the agent definitions and their hooks (exported as the types of
            the `@rse/ase` package), `agent-definition-schema` for the
            options, parameters, follow-up fields, and hook names of the
            definitions, `agent-definition-template` for the templates,
            `agent-definition-loader` for the built-in kinds, the discovery
            of the definition kinds, and the YAML, TypeScript, JavaScript,
            and built-in definition loading, `agent-definition-core` for the
            resolution and validation of the definitions, and
            the directory
            `tool/src/ase-agent-definition-builtin/` with the files
            `{rebooter,condenser,griller,implementer,qualifier,integrator,editor,estimator,researcher}.ts`
            for the declarative definitions of the modes of the built-in
            agents

        -   `agent-process` for the `ase agent <kind> start|status|log|stop|restart`
            commands of a single agent, and `agent-fleet` for the
            `ase agent fleet` supervisor of multiple agents and the agent
            relay

        -   the agent relay, selected by `project.relay.url` and passing the
            live presence of the agents to the task boards:
            `agent-relay-server-cli` for the `ase agent relay` CLI wrapper,
            `agent-relay-core` for the transport-agnostic in-memory
            presence, `agent-relay-server-bind` for its HTTP and WebSocket
            binding (mountable into the task store server), and
            `agent-relay-client` for the relay URL resolution, the client,
            and the presence reporter of the agents

    -   `tool/bin/ase`: the published shim, loading compiled output from `dst/`

    -   `tool/man/ase{,-xxx{,-yyy}}.md`: the Unix manual pages of all CLI
        commands (one per command and command group, where the pages of a
        group with third-level commands like `ase task store` cover them),
        in the *remark-man* Markdown format, copied at build-time into
        `dst/man/*.md` (shown by `ase man`); they
        document only the user-facing CLI surface (commands, options,
        arguments, configuration, and files), *not* the internals of
        `tool/src/` (modules, classes, functions, types, and their
        interplay), so consult the source code for the latter and never
        add implementation details to the manual pages

    -   `tool/plugin/` and `tool/.claude-plugin/`: build-time copies of
        `plugin/` and `.claude-plugin/` -- never edit them, they are regenerated

-   `pages/`: the GitHub Pages site (https://ase.tools), an *Astro* project

    -   `pages/src/pages/`: the pages of the site (`index.astro`, `author`,
        `design`, `highlights`, `news`, `project`, `setup`, `usage`,
        `workflows`, `typing-demo`, and `usecases/[usecase]`), all based on
        `pages/src/layouts/BaseLayout.astro`

    -   `pages/src/components/*.astro`: the page sections (`Section-*`),
        modals (`Modal-*`), widgets (`Widget-*`), and client-side features
        (`Feature-*`)

    -   `pages/src/styles/theme.css`: the global stylesheet (Tailwind CSS,
        fonts, and theme) of the site

    -   `pages/src/data/*.ts`: the content data, especially `skills.ts` (the
        single source of truth for skill grouping and ordering, mirrored by
        the skill groups of `tool/src/ase-man-catalog.ts`, so keep both in
        sync),
        `manpages.ts` (the CLI command tree, read at build-time from
        `tool/man/*.md`), `news.ts` (the release news, read at build-time
        from `NEWS.md`), `terminology.ts` (the term definitions, imported at
        build-time from the sibling `terminology.md`), and
        `comparison.ts`, `fit.ts`, `methods.ts`,
        `nav.ts`, `previews.ts`, `site.ts`, `testimonials.ts`,
        `usecases.ts`, and `usps.ts`

Additionally, the repository root carries `docs/` (hand-written
documentation and diagram sources), `etc/` (the top-level `stx.conf` and the
version bumping script `version.mts`), `CHANGELOG.md` (the detailed
change log, also the source of the GitHub release notes), `NEWS.md` (the
user-facing release news, also rendered by `pages/`),
`.claude-plugin/marketplace.json` and `.github/plugin/marketplace.json`
(the plugin marketplace manifests), `.github/workflows/static.yml` (the
GitHub Pages deployment of `pages/`), and `bin/ase` (resp. `bin/ase.bat`
on Windows, both delegating to `bin/ase.js`), a development shim which
builds `tool/` on demand and runs it with `ASE_SETUP_DEV=1`.

## Build System

Build orchestration uses `@rse/stx`, not plain npm scripts. In every
directory the only npm script is `npm start`, which invokes stx with the
local `etc/stx.conf`.

The top-level targets in the repository root fan out into all three
deliverables:

```
npm start lint          # lint  plugin, tool, and pages
npm start build         # build plugin, tool, and pages
npm start upd           # update all package.json dependency versions
npm start tokei         # show project statistics
npm start clean         # remove regularly built files
npm start distclean     # also remove node_modules and package-lock.json
npm start publish       # lint, bump version, build, commit, tag, push, npm publish, GitHub release
npm start publish-minor # same as "publish", but bumping the minor instead of the release version
npm start publish-major # same as "publish", but bumping the major instead of the release version
```

The per-deliverable targets are:

```
cd plugin
npm start lint          # markdownlint-cli2 + eslint over meta/, skills/, agents/,
                        # and output-styles/, tsc over mods/, and "claude plugin validate"
npm start build         # lint, then regenerate skills/ase-help-intent/data.md
                        # and meta/ase-format-specbook.{md,yaml}
npm start fetch-types   # force re-download of mods/claude-code.d.ts

cd tool
npm start lint          # eslint over src/ + vue-tsc type-check of the web board client
npm start build         # lint + build-cmd + build-man + build-font + build-plugin
npm start build-cmd     # tsc of the program and its public types + vite build
                        # of the web board client (emits into dst/)
npm start build-man     # copy of man/*.md into dst/man/*.md
npm start build-font    # copy of the bundled rasterizer fonts into dst/font/*.ttf
                        # and of the task chat fonts into dst/font-chat/*.ttf
npm start build-plugin  # copy ../plugin and ../.claude-plugin into the package
npm start build-container # build and push the multi-arch container image (etc/ase.dockerfile)
npm start build-watch   # nodemon rebuild on src/**/*.{ts,vue,styl,html}
npm start lint-watch    # nodemon relint on src/**/*.{ts,vue}

cd pages
npm start lint          # astro check + eslint over src/**/*.{ts,astro}
npm start build         # lint, then astro build (emits into dst/)
npm start dev           # astro dev
npm start preview       # astro preview
npm start typing-demo   # re-record the typing demo GIF via Playwright
```

Each of `plugin`, `tool`, and `pages` additionally provides `clean` and
`distclean`. No test target is defined anywhere.

## Setup

```
ase setup install                # install    tool and plugin
ase setup update                 # update     tool and plugin
ase setup uninstall              # uninstall  tool and plugin
ase setup enable                 # enable     plugin (without uninstalling)
ase setup disable                # disable    plugin (without uninstalling)
ase setup status                 # report     plugin, MCP server, output style, function hooks, statusline, and telemetry registrations
ase setup mcp list               # list       pre-defined foreign MCP servers
ase setup mcp activate           # activate   foreign MCP servers (keys in ASE_MCP_KEY_<ID>)
ase setup mcp deactivate         # deactivate foreign MCP servers
ase setup statusline activate    # activate   ASE statusline
ase setup statusline deactivate  # deactivate ASE statusline
ase setup telemetry activate     # activate   OTLP export towards ASE
ase setup telemetry deactivate   # deactivate OTLP export towards ASE
```

All `ase setup` sub-commands -- except `ase setup mcp list` -- accept
`--tool claude|copilot|codex` (default: `claude`, or `$ASE_TOOL`; the
statusline is unsupported for `codex`) and, for `claude` only,
`--scope user|project|local` (default: `user`, except for `update`,
`uninstall`, `enable`, and `disable`, which auto-detect the scope of the
existing plugin installation). The exceptions are `ase setup status`,
which reports *all* scopes at once, and `ase setup telemetry
activate|deactivate`, which always writes user-level configuration, and
hence both take no `--scope`. Additionally, `install`, `update`, and
`uninstall` accept `--dev` (default: `$ASE_SETUP_DEV`) to use the local
working copy instead of the remote or bundled repository, `update`
accepts `--force` to update even if already at the latest version, and
`install` accepts `--statusline` to additionally activate the statusline.

## CLI Commands

Beyond `ase setup`, the CLI provides:

-   `ase config`: the layered `user` < `project` < `task` < `override` < `session`
    configuration, where `ASE_CONFIG_DIR` and `ASE_STATE_DIR` relocate the per-user
    directories and the read-only `override` scope of `$ASE_CONFIG_DIR/override.yaml`
    exists only with `ASE_CONFIG_DIR` set

-   `ase alias`: the skill command aliases of the user and the project:
    full aliases (provided as generated shim skills), option aliases, and
    option defaults of the skills, applied by the option parser `ase_getopt`
    (which also accepts the negation `--no-x` of every option `--x`)

-   `ase service`: the per-project background HTTP service

-   `ase mcp`: the stdio-to-service MCP bridge

-   `ase hook`: the agent tool hook handlers

-   `ase statusline`: the statusline renderer

-   `ase task`: the persisted task plans, including `ase task board` for
    the interactive task board in terminal and browser, `ase task chat`
    for the chat with the agent tool about a task (an `ase chat` in the
    session of the task), and `ase task store` for the task store server

-   `ase chat`: the interactive chat with the agent tool, in a new,
    unnamed session, resp. in a named session, which is resumed, else
    created, optionally detachable (kept running by the service in a
    pseudo-terminal session while detached, until its idle time of
    `--idle` resp. `agent.chat.idle` or its end via `--kill`)

-   `ase agent`: the autonomous agents, each running in its own process,
    managed individually via `ase agent <kind> start|status|log|stop|restart`
    (e.g. `ase agent implementer start -p 2`):

    -   the task lifecycle agents `implementer`, `qualifier`, and
        `integrator`, which together drive the `enterprise` task lifecycle
        model headless from the planned to the integrated tasks

    -   the planning agents `rebooter`, `condenser`, and `griller`, which
        re-create (via `ase-task-reboot --ground`), condense, resp. grill
        (via `ase-task-grill --ground --auto`) the plans of the `DRAFTED`
        tasks of the `enterprise`
        lifecycle model explicitly assigned to them
        (`DRAFTED` > `PLANNING` > `DRAFTED`, unassigned afterwards)

    -   the `editor` agent, which processes the prompt-driven edit requests
        of the task boards in any lifecycle model

    -   the `estimator` agent, which estimates the effort (the `Effort:`
        key) of the tasks without a valid one in any lifecycle model
        (mode `phase`, intended for the final estimation), resp. of the
        tasks of the `estimate` requests of the task boards in any
        unfinished status (mode `request`, intended for dry-runs)

    -   the `researcher` agent, which researches the plans of the `DRAFTED`
        tasks of the `enterprise` lifecycle model explicitly assigned to
        it (mode `phase`, intended for researching and grounding the plan
        content), resp. processes the `research` requests of the task
        boards in any lifecycle model (mode `request`, intended for
        topic-driven research), appending a research report (Web research
        plus source artifact grounding) to the `research` attachment of
        the tasks and refining their plans

    -   the agents of the definition kinds, whose entire behavior is
        configured by a definition file `<kind>.{yaml,yml,ts,mts,js,mjs,cjs}`
        of the project (`.ase/agents/`) or of the user (`agents/` of the
        user configuration directory), where a definition kind replaces a
        built-in kind of the same name, resp. by the options of the `adhoc`
        agent (with example definitions in `tool/man/ase-agent-adhoc.md`); the
        built-in agents are themselves declarative definitions run by the
        same agent engine

    -   `ase agent relay`: the per-user agent relay server, passing the
        live presence of the agents to the task boards

    -   `ase agent fleet start|status|log|stop|restart`: a fleet of agents (and of
        the relay) of a YAML configuration (initially created via `ase
        agent fleet init`), run through a supervising process, restarting
        every exited member with an exponential backoff

-   `ase artifact`: the artifact kind resolution

-   `ase spec`: the SpecBook specification initializing, linting, exporting,
    querying, and previewing, and the searching of shareable SpecBook schema configurations

-   `ase man`: the interactive browser of the manual pages of `tool/man/`
    and of the skills shipped with the tool (plain text outside a terminal)

-   `ase util`: the utility commands `ase util meta` (plugin meta file
    output), `ase util diagram` (Mermaid and D2 rendering), `ase util worktree`
    (ASE worktree path resolution), `ase util mint` (hash-derived
    identifier minting), `ase util metric` (text length metrics),
    `ase util rasterize` (SVG/PNG/GIF/JPEG rasterizing into PNG, Kitty, iTerm2 IIP,
    SIXEL, or text art, with bundled fonts copied into `dst/font/` at build-time),
    `ase util cve` (vulnerability information merged from CVE.org, NVD, EPSS,
    CISA KEV, OSV.dev, and GitHub Advisories), `ase util vex` (the published
    VEX status of the project on a CVE, out of its local CSAF, CycloneDX,
    OpenVEX, or SPDX 3 documents), `ase util session` (the metadata and the
    normalized event timeline of the on-disk transcript of a Claude Code, Codex,
    or Copilot CLI session), `ase util open` (the opening of a file, a URL, or
    the payload of standard input with the default or a given app of the
    platform, similar to `open-cli`), and
    `ase util compat` (expected probe values of the `ase-meta-compat`
    self-test skill, for inspection by humans)

See the manual pages `tool/man/*.md` (e.g. `ase man ase`) for the full details.

## Code Style

Strict TypeScript conventions are enforced in `tool/src/`: no semicolons
(except inside `for`), double quotes, K&R braces, no braces around
single-statement `if`/`while` blocks, vertically-aligned operators
on similar consecutive lines, `/* ... */` block comments with two
leading/trailing spaces, parens around all arrow parameters, and line
breaks before `else`/`catch`/`finally`. Match existing formatting
exactly when editing.
