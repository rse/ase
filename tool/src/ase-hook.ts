/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import path                                               from "node:path"
import fs                                                 from "node:fs"
import os                                                 from "node:os"

import { Command }                                        from "commander"
import { execaSync }                                      from "execa"
import { quote }                                          from "shell-quote"
import * as v                                             from "valibot"

import type Log                                           from "./ase-lib-log.js"
import Version                                            from "./ase-lib-version.js"
import { Config, sessionState }                           from "./ase-config-core.js"
import { configSchema }                                   from "./ase-config-schema.js"
import { parseScope, userStateDir }                       from "./ase-config-scope.js"
import { gitProjectRoot, gitToplevel }                    from "./ase-config-scope.js"
import { readStdin, writeStdout }                         from "./ase-lib-stdio.js"
import { Task }                                           from "./ase-task.js"
import * as TaskFormat                                    from "./ase-task-format.js"
import { parseTool, type Tool }                           from "./ase-setup-common.js"
import { Aliases, aliasScopes }                           from "./ase-alias-core.js"

/*  per-tool dispatch table for the parts that actually differ between
    Anthropic Claude Code CLI, GitHub Copilot CLI, and OpenAI Codex CLI hook integrations.  */
type ToolSpec = {
    toolNameField:           "tool_name"  | "toolName"
    toolInputField:          "tool_input" | "toolArgs"
    bashToolName:            "Bash" | "bash"
    mcpToolNamePattern:      RegExp
    addonMcpToolNamePattern: RegExp
    preToolUseWrapped:       boolean
    preToolUseEvent:         "PreToolUse" | "preToolUse"
    approvalEvent:           "PreToolUse" | "PermissionRequest"
}

/*  the addon MCP servers whose tools get auto-approved  */
const addonMcpServers = [
    "chat-alibaba-qwen",
    "chat-deepseek",
    "chat-google-gemini",
    "chat-openai-chatgpt",
    "chat-xai-grok",
    "chat-zai-glm",
    "search-brave",
    "search-exa",
    "search-perplexity"
]

/*  build a per-tool regular expression matching the tool names exposed
    by the addon MCP servers: Anthropic Claude Code CLI prefixes them as
    "mcp__<server>__<tool>", whereas GitHub Copilot CLI prefixes them as
    "<server>-<tool>"  */
const addonMcpToolNamePattern = (prefix: string, suffix: string): RegExp => {
    const alternatives = addonMcpServers
        .map((server) => server.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
        .join("|")
    return new RegExp(`^${prefix}(?:${alternatives})${suffix}`)
}

/*  the per-tool dispatch table of the hook integrations  */
const toolSpecs: Record<Tool, ToolSpec> = {
    "claude": {
        toolNameField:           "tool_name",
        toolInputField:          "tool_input",
        bashToolName:            "Bash",
        mcpToolNamePattern:      /^mcp__plugin_ase_ase__.+/,
        addonMcpToolNamePattern: addonMcpToolNamePattern("mcp__", "__.+"),
        preToolUseWrapped:       true,
        preToolUseEvent:         "PreToolUse",
        approvalEvent:           "PreToolUse"
    },
    "copilot": {
        toolNameField:           "toolName",
        toolInputField:          "toolArgs",
        bashToolName:            "bash",
        mcpToolNamePattern:      /^ase-.+/,
        addonMcpToolNamePattern: addonMcpToolNamePattern("", "-.+"),
        preToolUseWrapped:       false,
        preToolUseEvent:         "preToolUse",
        approvalEvent:           "PreToolUse"
    },
    "codex": {
        toolNameField:           "tool_name",
        toolInputField:          "tool_input",
        bashToolName:            "Bash",
        mcpToolNamePattern:      /^mcp__ase__.+/,
        addonMcpToolNamePattern: addonMcpToolNamePattern("mcp__", "__.+"),
        preToolUseWrapped:       true,
        preToolUseEvent:         "PreToolUse",
        approvalEvent:           "PermissionRequest"
    }
}

/*  schema (and derived type) of the tool invocation input fields
    inspected by the tool-approval decision logic  */
const toolInputSchema = v.object({
    command:   v.optional(v.string()),
    skill:     v.optional(v.string()),
    args:      v.optional(v.string()),
    file_path: v.optional(v.string())
})
type ToolInput = v.InferOutput<typeof toolInputSchema>

/*  maximum tolerated age of an idle session directory: the session-end hook
    removes it regularly, but a crashed or SIGKILLed agent leaves it behind
    forever, so orphans are garbage-collected once they exceed this age  */
const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

/*  maximum number of trailing transcript bytes scanned by the stop hook
    for the assistant text of the current turn  */
const TRANSCRIPT_TAIL_BYTES = 4 * 1024 * 1024

/*  the HTML void elements, whose self-closing tags are no template placeholders  */
const htmlVoidElements = new Set([ "area", "base", "br", "col", "embed", "hr", "img",
    "input", "link", "meta", "param", "source", "track", "wbr" ])

/*  schema of the transcript entries inspected by the stop hook  */
const transcriptEntrySchema = v.object({
    type:        v.optional(v.string()),
    isMeta:      v.optional(v.boolean()),
    isSidechain: v.optional(v.boolean()),
    message:     v.optional(v.object({
        content: v.optional(v.union([ v.string(), v.array(v.looseObject({
            type:  v.optional(v.string()),
            text:  v.optional(v.string()),
            id:    v.optional(v.string()),
            name:  v.optional(v.string()),
            input: v.optional(v.looseObject({
                skill: v.optional(v.string()),
                args:  v.optional(v.string())
            }))
        })) ]))
    }))
})
type TranscriptEntry = v.InferOutput<typeof transcriptEntrySchema>

/*  the number of "ase hook session-rules" parts wired in "plugin/hooks/hooks*.json"  */
const SESSION_RULES_PARTS = 6

/*  the ASE session information determined by the session-start hook  */
type SessionInfo = Record<"version" | "versionHint" | "pluginRoot" | "persona" | "guidance" | "diagram" |
    "diagramProbe" | "userId" | "projectId" | "boxing" | "lifecycle" | "defaultSource" | "defaultChangeset" |
    "defaultTarget" | "specBasedir" | "specSchema" | "getoptTuned" | "taskId" | "sessionId" | "headless", string>

/*  CLI command "ase hook"  */
export default class HookCommand {
    constructor (private log: Log) {}

    /*  validate a session id against the accepted character set  */
    private isValidSessionId (id: string): boolean {
        return /^[A-Za-z0-9._-]+$/.test(id) && id !== "." && id !== ".."
    }

    /*  resolve the base directory holding all per-session state  */
    private sessionBaseDir (): string {
        return path.join(userStateDir(), "session")
    }

    /*  garbage-collect orphaned session directories left behind by agents
        which died before their session-end hook could run; a live session
        usually refreshes its directory's mtime, as its locked configuration
        accesses create lock files inside it, so plain age is a sufficient
        liveness heuristic  */
    private pruneStaleSessions (currentSessionId: string): void {
        const base = this.sessionBaseDir()
        let entries: fs.Dirent[]
        try {
            entries = fs.readdirSync(base, { withFileTypes: true })
        }
        catch {
            /*  best-effort: no base directory yet, or unreadable  */
            return
        }
        const deadline = Date.now() - SESSION_MAX_AGE_MS
        for (const entry of entries) {
            if (!entry.isDirectory() || entry.name === currentSessionId)
                continue
            const dir = path.join(base, entry.name)
            try {
                if (fs.statSync(dir).mtimeMs >= deadline)
                    continue
                fs.rmSync(dir, { recursive: true, force: true })
                this.log.write("debug", `hook: pruned stale session directory: ${dir}`)
            }
            catch {
                /*  best-effort: ignore vanished or undeletable directories  */
            }
        }
    }

    /*  drain and discard the stdin event payload  */
    private async drainStdin (): Promise<void> {
        await readStdin().catch(() => "")
    }

    /*  best-effort JSON parse with valibot schema validation: returns
        an empty object on blank input, malformed JSON, or schema
        mismatch, so callers can treat the result uniformly. Extra
        properties in the data are tolerated; only the declared schema
        entries are required to match.  */
    private parseJSON<TSchema extends v.BaseSchema<unknown, object, v.BaseIssue<unknown>>>
    (text: string, schema: TSchema): v.InferOutput<TSchema> {
        const empty = {} as v.InferOutput<TSchema>
        if (text.trim() === "")
            return empty
        let raw: unknown
        try {
            raw = JSON.parse(text)
        }
        catch {
            /*  best-effort: return empty object on malformed JSON  */
            return empty
        }
        const result = v.safeParse(schema, raw)
        if (!result.success)
            return empty
        return result.output
    }

    /*  recursively expand "@<path>" file references in a Markdown text,
        resolving paths relative to the directory of the containing file  */
    private expandReferences (text: string, baseDir: string, visited = new Set<string>()): string {
        return text.replace(/@(\S+)/g, (match, ref: string) => {
            let resolved = ref
            if (resolved.startsWith("~/"))
                resolved = path.join(os.homedir(), resolved.slice(2))
            const abs = path.isAbsolute(resolved) ? resolved : path.resolve(baseDir, resolved)
            if (visited.has(abs))
                return match
            if (!fs.existsSync(abs))
                return match
            let content: string
            try {
                content = fs.readFileSync(abs, "utf8")
            }
            catch {
                return match
            }
            const next = new Set(visited)
            next.add(abs)
            return this.expandReferences(content, path.dirname(abs), next)
        })
    }

    /*  determine the plugin root directory (the environment variable
        carrying it differs per tool), throwing if it cannot be found  */
    private pluginRoot (tool: Tool): string {
        let pluginRootVars: string[]
        if (tool === "copilot")
            pluginRootVars = [ "COPILOT_PLUGIN_ROOT" ]
        else if (tool === "codex")
            pluginRootVars = [ "PLUGIN_ROOT", "CLAUDE_PLUGIN_ROOT" ]
        else
            pluginRootVars = [ "CLAUDE_PLUGIN_ROOT" ]
        const pluginRoot = pluginRootVars
            .map((varName) => process.env[varName] ?? "")
            .find((value) => value !== "") ?? ""
        if (pluginRoot === "")
            throw new Error(`${pluginRootVars.join("/")} environment variable is not set`)
        return pluginRoot
    }

    /*  determine the plugin root directory like "pluginRoot", but return
        an empty string instead of throwing, so callers on the hot path of
        a tool-approval decision can silently decline to auto-approve  */
    private pluginRootSafe (tool: Tool): string {
        try {
            return this.pluginRoot(tool)
        }
        catch {
            return ""
        }
    }

    /*  read a plugin file, throwing a descriptive error on failure  */
    private readPluginFile (file: string, what: string): string {
        try {
            return fs.readFileSync(file, "utf8")
        }
        catch (err) {
            throw new Error(`failed to read ${what}: ${file}`, { cause: err })
        }
    }

    /*  determine the version hint on a tool/plugin version mismatch,
        an available tool update, and a development setup  */
    private async versionHint (versionCurrentPlugin: string): Promise<string> {
        const versionCurrentTool = Version.current()
        const versionLatestTool  = await Version.latest()
        const versionHints: string[] = []
        if (versionCurrentPlugin !== versionCurrentTool)
            versionHints.push("**WARNING:** version *mismatch*: " +
                `tool: **${versionCurrentTool}**, plugin: **${versionCurrentPlugin}**`)
        if (versionCurrentTool !== versionLatestTool)
            versionHints.push(`**NOTICE:** *latest* version: **${versionLatestTool}**, please update!`)
        if (process.env.ASE_SETUP_DEV !== undefined)
            versionHints.push("**NOTICE:** *development* setup")
        return versionHints.length > 0 ? "(" + versionHints.join(", ") + ")" : ""
    }

    /*  switch to the project directory announced in the event payload: GitHub
        Copilot CLI runs its hooks in the plugin installation directory, so
        every working-directory-relative lookup -- most notably the layered
        configuration files -- would otherwise miss the project entirely  */
    private switchDir (dir: string | undefined): void {
        if (dir === undefined || dir === "")
            return
        if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
            this.log.write("warning", `hook: ignoring invalid project directory: ${dir}`)
            return
        }
        process.chdir(dir)
    }

    /*  determine the project directory: the Git project root of "cwd" (for a temporary
        ASE worktree its owning working copy, as for the project service), or "cwd"
        itself when outside a Git working tree  */
    private determineProjectDir (cwd: string): string {
        return gitProjectRoot(cwd) ?? cwd
    }

    /*  determine the project id: the valid configured "project.id", or else
        the id derived from the already resolved project directory  */
    private determineProjectId (projectDir: string, cfg: Config): string {
        let configuredId = String(cfg.get("project.id") ?? "")
        if (configuredId !== "" && !TaskFormat.ID_RE.test(configuredId)) {
            this.log.write("warning", `hook: ignoring invalid configured "project.id" "${configuredId}" ` +
                "(must match [A-Za-z0-9_-]+)")
            configuredId = ""
        }
        return configuredId || Task.projectIdOf(projectDir)
    }

    /*  append environment variable exports to the environment file of
        Anthropic Claude Code CLI (the other tools have no equivalent mechanism)  */
    private writeEnvFile (tool: Tool, vars: Record<string, string>): void {
        const envFile = tool === "claude" ? (process.env.CLAUDE_ENV_FILE ?? "") : ""
        if (envFile === "")
            return
        const script = Object.entries(vars)
            .map(([ name, value ]) => `export ${name}=${quote([ value ])}\n`)
            .join("")
        try {
            fs.appendFileSync(envFile, script, "utf8")
        }
        catch (err: unknown) {
            const message = err instanceof Error ? err.message : String(err)
            this.log.write("warning", `hook: failed to write environment file: ${message}`)
        }
    }

    /*  handler for "ase hook session-start" (all tools)  */
    private async doSessionStart (tool: Tool): Promise<number> {
        /*  determine plugin root (env var name differs per tool)  */
        const pluginRoot = this.pluginRoot(tool)

        /*  determine path to external files  */
        const filePkg   = path.join(pluginRoot, ".claude-plugin", "plugin.json")
        const fileMd    = path.join(pluginRoot, "meta", "ase-constitution.md")
        const fileStyle = path.join(pluginRoot, "output-styles", "ase-terse.md")

        /*  read external files  */
        const pkg   = this.readPluginFile(filePkg,   "plugin manifest")
        const md    = this.readPluginFile(fileMd,    "constitution file")
        const style = this.readPluginFile(fileStyle, "output style file")

        /*  determine own version  */
        const pkgObj = this.parseJSON(pkg, v.object({ version: v.optional(v.string()) }))
        const versionCurrentPlugin = pkgObj.version ?? ""
        const versionHint          = await this.versionHint(versionCurrentPlugin)

        /*  read session information (Anthropic Claude Code CLI uses snake_case fields,
            GitHub Copilot CLI uses camelCase fields)  */
        const stdin = await readStdin().catch(() => "")
        const input = this.parseJSON(stdin, v.object({
            session_id: v.optional(v.string()),
            sessionId:  v.optional(v.string()),
            cwd:        v.optional(v.string()),
            source:     v.optional(v.string())
        }))

        /*  determine session id  */
        const sessionId = this.pickSessionId(input)

        /*  adopt the project directory before any context is derived from the
            working directory, especially the layered configuration below
            (GitHub Copilot CLI only -- the other tools already run their
            hooks inside the project directory)  */
        if (tool === "copilot")
            this.switchDir(input.cwd)

        /*  garbage-collect orphaned session directories of previous agent runs  */
        this.pruneStaleSessions(sessionId)

        /*  establish config context (session-scoped only if a valid sessionId is present)  */
        const hasSession = this.isValidSessionId(sessionId)
        const cfg = new Config("config", configSchema, this.log,
            hasSession ? parseScope(`session:${sessionId}`) : parseScope(undefined))

        /*  determine the project directory, by which the project service determines the
            sessions of its project (to attach them to the usage windows of their tasks
            assigned elsewhere), and the working tree (differing inside a temporary ASE
            worktree only), which the MCP server can only learn from here under GitHub
            Copilot CLI, as it is started there in the plugin installation directory  */
        const cwd        = input.cwd ?? process.cwd()
        const projectDir = this.determineProjectDir(cwd)
        const workDir    = gitToplevel(cwd) ?? cwd

        cfg.read()

        /*  determine headless mode  */
        const headless = process.env.ASE_HEADLESS === "true" ? "true" : "false"

        /*  determine task id and persist it, together with both directories (see above)
            and the headless mode (as the project service never attaches the headless
            sessions of the agents, which book their usage themselves, to usage windows),
            into the internal session state (only when scoped to a real session),
            normalizing the path separators of the directories, as Git reports them
            with forward slashes even on Windows, and keeping the task id set earlier
            on a compaction or resume of the session  */
        let taskId = process.env.ASE_TASK_ID ?? "default"
        if (hasSession) {
            const state = sessionState(this.log, sessionId)
            state.lock(() => {
                state.read()
                const task = state.get("task")
                if ((input.source === "compact" || input.source === "resume") && typeof task === "string")
                    taskId = task
                state.set("task", taskId)
                state.set("basedir", path.resolve(projectDir))

                /*  record the working tree only if it differs, as ASE versions before 2.2.1
                    do not know this key and hence would refuse to write the state  */
                if (path.resolve(workDir) !== path.resolve(projectDir))
                    state.set("workdir", path.resolve(workDir))
                else
                    state.delete("workdir")
                state.set("headless", headless)
                state.write()
            })
        }

        /*  initialize agent activity status  */
        this.writeAgentStatus("ready")

        /*  determine project id  */
        const projectId = this.determineProjectId(projectDir, cfg)

        /*  determine user id  */
        const userId = process.env.USER ?? process.env.LOGNAME ?? "unknown"

        /*  helper function: determine a setting from the configuration  */
        const setting = (key: string, envVar: string, dflt: string): string =>
            this.configSetting(cfg, key, envVar, dflt)

        /*  determine agent persona style, agent guidance level,
            project boxing transparency, and project task lifecycle  */
        const persona   = this.personaStyle(cfg)
        const guidance  = setting("agent.guidance",         "ASE_GUIDANCE_LEVEL",         "normal")
        const boxing    = setting("project.boxing",         "ASE_PROJECT_BOXING",         "white")
        const lifecycle = setting("project.task.lifecycle", "ASE_PROJECT_TASK_LIFECYCLE", "solo")

        /*  determine agent diagram format, resolving "auto" by a probe of the
            terminal environment on whether the agent tool can show inline images  */
        const { Rasterize } = await import("./ase-util-rasterize.js")
        const diagramProbe  = Rasterize.detectInlineImages() ? "image" : "text"
        const diagramFormat = setting("agent.diagram.format", "ASE_DIAGRAM_FORMAT", "auto")
        const diagram       = diagramFormat === "auto" ? diagramProbe : diagramFormat

        /*  determine the defaults of the change set flow keys of the task plans  */
        const defaultSource    = setting("project.task.default.source",    "ASE_PROJECT_TASK_DEFAULT_SOURCE",    "worktree")
        const defaultChangeset = setting("project.task.default.changeset", "ASE_PROJECT_TASK_DEFAULT_CHANGESET", "worktree")
        const defaultTarget    = setting("project.task.default.target",    "ASE_PROJECT_TASK_DEFAULT_TARGET",    "source")

        /*  determine the whitespace-separated lists of specification base directories
            and of SpecBook schema configurations (empty: the bundled standard schema)  */
        const specBasedir = String(cfg.get("project.artifact.spec.basedir") ?? "")
        const specSchema  = String(cfg.get("project.artifact.spec.schema")  ?? "")

        /*  synchronize the shim skills of the full aliases of both scopes for the agent
            tool (e.g. after a pull of a changed project alias file), and determine the
            skills with option aliases or option defaults, whose options always have to be
            parsed by the option parser of the service, never locally by the agent itself  */
        let getoptTuned = ""
        try {
            const aliases = Aliases.load()
            getoptTuned = aliases.tuned().join(" ")
            for (const scope of aliasScopes)
                for (const change of aliases.sync(scope, tool))
                    this.log.write("debug", `hook: alias: ${change}`)
        }
        catch (err: unknown) {
            this.log.write("warning", `hook: ${err instanceof Error ? err.message : String(err)}`)
        }

        /*  publish the ASE session information and emit it as the hook output payload  */
        const payload = this.publishSessionInfo(tool, {
            version: versionCurrentPlugin, versionHint, pluginRoot, persona, guidance, diagram, diagramProbe, userId, projectId,
            boxing, lifecycle, defaultSource, defaultChangeset, defaultTarget,
            specBasedir, specSchema, getoptTuned, taskId, sessionId, headless
        }, md, path.dirname(fileMd), style)

        /*  suppress the banner on a resumed, forked, or compacted session, as the conversation
            (with its banner) is either shown again above or was already shown before  */
        if (input.source === "resume" || input.source === "fork" || input.source === "compact")
            delete payload.systemMessage
        await writeStdout(JSON.stringify(payload))
        return 0
    }

    /*  determine a setting from the explicitly configured scopes, falling back to
        an environment variable and a default; the built-in "default" scope layer
        is deliberately skipped, as its preset value is always present and would
        hence shadow the environment variable  */
    private configSetting (cfg: Config, key: string, envVar: string, dflt: string): string {
        const val = cfg.getExplicit(key)
        return typeof val === "string" ? val : (process.env[envVar] ?? dflt)
    }

    /*  determine the agent persona style  */
    private personaStyle (cfg: Config): string {
        return this.configSetting(cfg, "agent.persona", "ASE_PERSONA_STYLE", "engineer")
    }

    /*  reduce the conditional persona rules to the rule blocks whose condition
        names the persona style "style" (without their condition), so only the
        rules of the active style are injected; on an unknown style, keep all rules  */
    private personaRules (md: string, style: string): string {
        const rules: string[] = []
        let keep: boolean | null = null
        for (const line of md.split(/\r?\n/)) {
            const m = line.match(/^- {3}If <ase-persona-style\/> is (.+):$/)
            if (m !== null) {
                const styles = [ ...m[1].matchAll(/`([^`]+)`/g) ].map((x) => x[1])
                keep = styles.includes(style)
            }
            else if (keep !== null && line.startsWith("    ")) {
                if (keep) {
                    const rule = line.slice(4)
                    rules.push(/^[\s-]/.test(rule) ? rule : `-   ${rule}`)
                }
            }
            else
                keep = null
        }
        if (rules.length === 0)
            return md
        return "\n## Persona Communication Style\n\n" +
            "*IMPORTANT*: The communication style in your outputs *MUST* follow the\n" +
            `following rules of the persona style \`${style}\` of <ase-persona-style/>.\n` +
            "Whenever the value of <ase-persona-style/> changes during a session, use\n" +
            "the `Read` tool to read the file `meta/ase-persona.md` of <ase-plugin-root/>\n" +
            "and strictly honor its rules for the new value instead.\n\n" +
            rules.join("\n") + "\n"
    }

    /*  handler for "ase hook session-persona" (all tools): inject the persona rules
        of the active persona style as a separate hook output, as agent tools like
        Anthropic Claude Code CLI persist any hook output beyond 10,000 characters
        to a file and only show a preview  */
    private async doSessionPersona (tool: Tool): Promise<number> {
        /*  read session information (see "session-start")  */
        const stdin = await readStdin().catch(() => "")
        const input = this.parseJSON(stdin, v.object({
            session_id: v.optional(v.string()),
            sessionId:  v.optional(v.string()),
            cwd:        v.optional(v.string())
        }))
        const sessionId = this.pickSessionId(input)
        if (tool === "copilot")
            this.switchDir(input.cwd)

        /*  determine persona style from the (session-scoped) configuration  */
        const cfg = new Config("config", configSchema, this.log,
            this.isValidSessionId(sessionId) ? parseScope(`session:${sessionId}`) : parseScope(undefined))
        cfg.read()
        const style = this.personaStyle(cfg)

        /*  read persona file and reduce it to the rules of the persona style  */
        const pluginRoot = this.pluginRoot(tool)
        const persona    = this.personaRules(
            this.readPluginFile(path.join(pluginRoot, "meta", "ase-persona.md"), "persona file"), style)

        /*  inject markdown into session context (same nesting as for "session-start")  */
        const payload: Record<string, unknown> = tool !== "copilot" ? {
            "hookSpecificOutput": {
                "hookEventName":     "SessionStart",
                "additionalContext": persona
            }
        } : {
            "additionalContext": persona
        }
        await writeStdout(JSON.stringify(payload))
        return 0
    }

    /*  the shared meta files injected once per session instead of being imported by the
        skills, and the maximum size of a single hook output (Anthropic Claude Code CLI
        caps it at 10,000 characters, OpenAI Codex CLI at roughly 2,500 tokens)  */
    private sessionRulesFiles = [
        "ase-control.md", "ase-control-subagent.md", "ase-control-worktree.md",
        "ase-skill.md", "ase-skill-hint.md", "ase-skill-tracking.md",
        "ase-skill-boxing.md", "ase-skill-boxed.md", "ase-dialog.md", "ase-getopt.md"
    ]
    private sessionRulesLimit = 9500

    /*  pack the shared meta files into parts not exceeding the hook output limit, where a file
        too large for a single part is split at its top-level paragraphs only  */
    private sessionRulesParts (pluginRoot: string): string[] {
        const sections: string[] = []
        for (const file of this.sessionRulesFiles) {
            const md     = this.readPluginFile(path.join(pluginRoot, "meta", file), "shared rules file")
            const chunks = [ "" ]
            for (const block of md.trim().split(/\n\n(?=\S)/)) {
                const last = chunks[chunks.length - 1]
                if (last !== "" && last.length + block.length > this.sessionRulesLimit - 200)
                    chunks.push(block)
                else
                    chunks[chunks.length - 1] = last === "" ? block : `${last}\n\n${block}`
            }
            for (const [ i, chunk ] of chunks.entries())
                sections.push(`<ase-rules file="${file}" part="${i + 1}/${chunks.length}">\n${chunk}\n</ase-rules>\n`)
        }
        const parts = [ "" ]
        for (const section of sections) {
            if (section.length > this.sessionRulesLimit)
                throw new Error(`shared rules section exceeds hook output limit: ${section.slice(0, 60)}`)
            if (parts[parts.length - 1].length + section.length > this.sessionRulesLimit)
                parts.push("")
            parts[parts.length - 1] += section
        }
        return parts
    }

    /*  handler for "ase hook session-rules" (all tools): inject a single part of the shared
        rules of the skills, as every hook output is limited in size on its own  */
    private async doSessionRules (tool: Tool, part: number): Promise<number> {
        await this.drainStdin()
        const parts   = this.sessionRulesParts(this.pluginRoot(tool))
        const context = parts[part - 1] ?? ""
        if (part === 1 && parts.length > SESSION_RULES_PARTS)
            this.log.write("error", `hook: shared rules need ${parts.length} parts, but only ${SESSION_RULES_PARTS} are wired`)
        await writeStdout(JSON.stringify(tool !== "copilot" ? {
            "hookSpecificOutput": {
                "hookEventName":     "SessionStart",
                "additionalContext": context
            }
        } : {
            "additionalContext": context
        }))
        return 0
    }

    /*  publish the ASE session information: export it to the shell commands and
        render it, together with the constitution markdown, the output style, and
        the deterministic ASE banner, into the "session-start" hook output payload  */
    private publishSessionInfo (tool: Tool, info: SessionInfo, md: string, mdDir: string, style: string): Record<string, unknown> {
        const {
            version, versionHint, pluginRoot, persona, guidance, diagram, diagramProbe, userId, projectId,
            boxing, lifecycle, defaultSource, defaultChangeset, defaultTarget,
            specBasedir, specSchema, getoptTuned, taskId, sessionId, headless
        } = info

        /*  provide ASE information to Anthropic Claude Code CLI shell commands
            (Anthropic Claude Code CLI only -- GitHub Copilot CLI has no equivalent mechanism)  */
        this.writeEnvFile(tool, {
            ASE_VERSION:                        version,
            ASE_PLUGIN_ROOT:                    pluginRoot,
            ASE_USER_ID:                        userId,
            ASE_PROJECT_ID:                     projectId,
            ASE_PROJECT_BOXING:                 boxing,
            ASE_PROJECT_TASK_LIFECYCLE:         lifecycle,
            ASE_PROJECT_TASK_DEFAULT_SOURCE:    defaultSource,
            ASE_PROJECT_TASK_DEFAULT_CHANGESET: defaultChangeset,
            ASE_PROJECT_TASK_DEFAULT_TARGET:    defaultTarget,
            ASE_SPEC_BASEDIR:                   specBasedir,
            ASE_SPEC_SCHEMA:                    specSchema,
            ASE_TASK_ID:                        taskId,
            ASE_SESSION_ID:                     sessionId,
            ASE_HEADLESS:                       headless,
            ASE_AGENT_TOOL:                     tool
        })

        /*  prepend ASE information to the constitution markdown (with its @<file> references expanded)  */
        let context =
            `<ase-version>${version}</ase-version>\n` +
            `<ase-version-hint>${versionHint}</ase-version-hint>\n` +
            `<ase-plugin-root>${pluginRoot}</ase-plugin-root>\n` +
            `<ase-persona-style>${persona}</ase-persona-style>\n` +
            `<ase-guidance-level>${guidance}</ase-guidance-level>\n` +
            `<ase-diagram-format>${diagram}</ase-diagram-format>\n` +
            `<ase-diagram-probe>${diagramProbe}</ase-diagram-probe>\n` +
            `<ase-user-id>${userId}</ase-user-id>\n` +
            `<ase-project-id>${projectId}</ase-project-id>\n` +
            `<ase-project-boxing>${boxing}</ase-project-boxing>\n` +
            `<ase-project-task-lifecycle>${lifecycle}</ase-project-task-lifecycle>\n` +
            `<ase-project-task-default-source>${defaultSource}</ase-project-task-default-source>\n` +
            `<ase-project-task-default-changeset>${defaultChangeset}</ase-project-task-default-changeset>\n` +
            `<ase-project-task-default-target>${defaultTarget}</ase-project-task-default-target>\n` +
            `<ase-spec-basedir>${specBasedir}</ase-spec-basedir>\n` +
            `<ase-spec-schema>${specSchema}</ase-spec-schema>\n` +
            `<ase-getopt-tuned>${getoptTuned}</ase-getopt-tuned>\n` +
            `<ase-task-id>${taskId}</ase-task-id>\n` +
            `<ase-session-id>${sessionId}</ase-session-id>\n` +
            `<ase-headless>${headless}</ase-headless>\n` +
            `<ase-agent-tool>${tool}</ase-agent-tool>\n` +
            "\n" + this.expandReferences(md, mdDir)

        /*  append the output style to the constitution markdown (GitHub
            Copilot CLI and OpenAI Codex CLI only -- Anthropic Claude Code CLI
            applies the plugin output style natively), stripping the
            YAML frontmatter which only Anthropic Claude Code CLI understands  */
        if (tool !== "claude")
            context += "\n" + style.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "")

        /*  build the deterministic ASE banner (rendered directly by the
            agent harness, independent of any model decision, so it is
            guaranteed to appear once in every non-headless session;
            Anthropic Claude Code CLI and OpenAI Codex CLI surface a top-level
            "systemMessage" field for this -- GitHub Copilot CLI has no equivalent);
            the trailing help hints are emitted only if the guidance level asks for them,
            and the inline ones only for Anthropic Claude Code CLI, which alone runs the mods  */
        const banner =
            "\n" +
            `\n⧉ ASE: ⎈ version: ${version}${versionHint !== "" ? " " + versionHint.replace(/\*/g, "") : ""}` +
            `\n⧉ ASE: ※ user: ${userId}, ⚑ project: ${projectId}` +
            `\n⧉ ASE: ◉ task: ${taskId}, ⏻ session: ${sessionId}` +
            `\n⧉ ASE: ☯ persona: ${persona}, ▶ guidance: ${guidance}, ▢ boxing: ${boxing}` +
            (guidance === "normal" || guidance === "verbose" ?
                "\n" +
                "\n⧉ ASE: ▷ hint: use \"/ase-help-intent <intent>\" for conversational skill command proposals" +
                "\n⧉ ASE: ▷ hint: use \"/ase-help-skill [<skill>]\" for conversational skill catalog or manpage lookup" +
                (tool === "claude" ?
                    "\n⧉ ASE: ▷ hint: use \"<intent> !!\" for inline skill command proposals" +
                    "\n⧉ ASE: ▷ hint: use \"/<skill> !!\" for inline skill command composition" +
                    "\n⧉ ASE: ▷ hint: use \"/<skill> //\" for inline skill manpage lookup" +
                    "\n⧉ ASE: ▷ hint: use \"[<filter>] //\" for inline skill manpage browsing" : "") : "")

        /*  inject markdown into session context.
            Anthropic Claude Code CLI and OpenAI Codex CLI expect the context nested in
            "hookSpecificOutput"; GitHub Copilot CLI expects a flat top-level
            "additionalContext" field.  */
        const payload: Record<string, unknown> = tool !== "copilot" ? {
            "hookSpecificOutput": {
                "hookEventName":     "SessionStart",
                "additionalContext": context
            }
        } : {
            "additionalContext": context
        }

        /*  attach the deterministic banner as a top-level "systemMessage"
            (only for the harnesses that support it and only when not
            running headless -- complementing the constitution box condition,
            which covers exactly the remaining harness GitHub Copilot CLI
            by letting the model emit the banner itself)  */
        if ((tool === "claude" || tool === "codex") && headless !== "true" && guidance !== "none")
            payload.systemMessage = banner
        return payload
    }

    /*  publish the agent activity marker to tmux as a per-pane user
        option, so tmux can render the live state via
        #{@ase_agent_status} (refreshed on tmux's own interval,
        independent of Anthropic Claude Code CLI's statusline repaint cadence).
        Notice: the Anthropic Claude Code CLI statusline is not usable for this case
        at all, as it is not repainted during agent processing!  */
    private writeAgentStatus (status: "busy" | "ready"): void {
        const icon = status === "busy" ? "▶" : "⏸"
        if (process.env.TMUX !== undefined
            && process.env.TMUX !== ""
            && process.env.TMUX_PANE !== undefined
            && process.env.TMUX_PANE !== "")
            execaSync("tmux", [ "set-option", "-p", "-t", process.env.TMUX_PANE,
                "@ase_agent_status", icon ], { stdio: "ignore", reject: false })
    }

    /*  handler for "ase hook user-prompt-submit" (all tools)  */
    private async doUserPromptSubmit (_tool: Tool): Promise<number> {
        await this.drainStdin()
        this.writeAgentStatus("busy")
        return 0
    }

    /*  handler for "ase hook interrupt" (Anthropic Claude Code CLI only): mark the agent
        as ready on a turn ended by an interrupt or an API error, as "Stop" fires on neither  */
    private async doInterrupt (_tool: Tool): Promise<number> {
        await this.drainStdin()
        this.writeAgentStatus("ready")
        return 0
    }

    /*  handler for "ase hook stop" (all tools)  */
    private async doStop (tool: Tool): Promise<number> {
        const stdin = await readStdin().catch(() => "")

        /*  safety net (Anthropic Claude Code CLI only): once per turn, re-prompt the
            model if its visible reply text of the turn still carries unfilled template
            placeholders (as weaker models tend to output them literally)  */
        if (tool === "claude") {
            const input = this.parseJSON(stdin, v.object({
                stop_hook_active:       v.optional(v.boolean()),
                transcript_path:        v.optional(v.string()),
                last_assistant_message: v.optional(v.string())
            }))
            if (input.stop_hook_active !== true) {
                const text = this.readTurnText(input.transcript_path ?? "") ?? input.last_assistant_message ?? ""
                const { placeholders, lines } = this.findPlaceholders(text)
                if (placeholders.length > 0) {
                    await writeStdout(JSON.stringify({
                        decision: "block",
                        reason:   "ASE: the reply contains unfilled template placeholders " +
                            `(${placeholders.join(", ")}) -- output only the following affected lines ` +
                            "again, with each placeholder replaced by its actual value, " +
                            "and repeat nothing else:\n" + lines.map((line) => `    ${line}`).join("\n")
                    }))
                    return 0
                }
            }
        }
        this.writeAgentStatus("ready")
        return 0
    }

    /*  read the current turn from the tail of a transcript: its genuine user prompt
        and its subsequent assistant entries (in order), or undefined if unreadable  */
    private readTurn (file: string): { prompt: string, entries: TranscriptEntry[] } | undefined {
        if (file === "")
            return undefined
        let data: string
        try {
            const fd = fs.openSync(file, "r")
            try {
                const size = fs.fstatSync(fd).size
                const len  = Math.min(size, TRANSCRIPT_TAIL_BYTES)
                const buf  = Buffer.alloc(len)
                fs.readSync(fd, buf, 0, len, size - len)
                data = buf.toString("utf8")
            }
            finally {
                fs.closeSync(fd)
            }
        }
        catch {
            return undefined
        }

        /*  scan backwards (where a truncated first line simply fails to parse)  */
        const entries: TranscriptEntry[] = []
        let prompt = ""
        const lines = data.split("\n")
        for (let i = lines.length - 1; i >= 0; i--) {
            const entry   = this.parseJSON(lines[i], transcriptEntrySchema)
            const content = entry.message?.content
            if (entry.isSidechain === true || content === undefined)
                continue
            if (entry.type === "assistant" && Array.isArray(content))
                entries.unshift(entry)
            else if (entry.type === "user" && entry.isMeta !== true
                && (typeof content === "string" || content.some((block) => block.type === "text"))) {
                prompt = typeof content === "string" ? content :
                    content.map((block) => block.type === "text" ? block.text ?? "" : "").join("\n")
                break
            }
        }
        return { prompt, entries }
    }

    /*  read the assistant text of the current turn from a transcript, or undefined if unreadable  */
    private readTurnText (file: string): string | undefined {
        const turn = this.readTurn(file)
        if (turn === undefined)
            return undefined
        return turn.entries.flatMap((entry) => Array.isArray(entry.message?.content) ?
            entry.message.content.flatMap((block) =>
                block.type === "text" && block.text !== undefined ? [ block.text ] : []) : []).join("\n")
    }

    /*  read the most recent skill load of the current turn from a transcript (a "Skill"
        tool use other than the one of "toolUseId", or else a skill command as the user
        prompt of the turn), or undefined if there is none or files or tasks were changed since it  */
    private readTurnSkill (file: string, toolUseId: string): { skill: string, args: string } | undefined {
        const turn = this.readTurn(file)
        if (turn === undefined)
            return undefined
        const editTools = /^(?:Edit|Write|NotebookEdit|MultiEdit|mcp__.+__ase_task_(?:edit|save|status))$/
        for (const entry of turn.entries.toReversed()) {
            const content = entry.message?.content
            if (!Array.isArray(content))
                continue
            for (const block of content.toReversed()) {
                if (block.type !== "tool_use" || block.id === toolUseId)
                    continue
                if (block.name === "Skill")
                    return { skill: block.input?.skill ?? "", args: block.input?.args ?? "" }
                else if (editTools.test(block.name ?? ""))
                    return undefined
            }
        }
        const m = turn.prompt.match(/<command-name>\/?([^<]+)<\/command-name>/)
        if (m === null)
            return undefined
        const a = turn.prompt.match(/<command-args>([\s\S]*?)<\/command-args>/)
        return { skill: m[1], args: a !== null ? a[1] : "" }
    }

    /*  find the distinct template placeholders (like "<ase-task-id/>") and
        template delimiters in a text, outside of its code blocks and spans,
        and the distinct lines carrying them  */
    private findPlaceholders (text: string): { placeholders: string[], lines: string[] } {
        const prose = text.replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1[ \t]*$/gm, "")
        const found = new Set<string>()
        const lines = new Set<string>()
        const re = /<\/?template>|<([a-z][a-z0-9]*(?:-[a-z0-9]+)*)(?:\s+[a-z][a-z0-9-]*="[^"]*")*\s*\/>/g
        for (const line of prose.split("\n")) {
            for (const m of line.replace(/(`+).*?\1/g, "").matchAll(re)) {
                if (m[1] === undefined || !htmlVoidElements.has(m[1])) {
                    found.add(m[1] !== undefined ? `<${m[1]}/>` : m[0])
                    lines.add(line.trim())
                }
            }
        }
        return { placeholders: Array.from(found).slice(0, 10), lines: Array.from(lines).slice(0, 10) }
    }

    /*  handler for "ase hook session-end" (all tools)  */
    private async doSessionEnd (_tool: Tool): Promise<number> {
        /*  determine session id  */
        const sessionId = await this.readSessionIdFromStdin()

        /*  remove the session directory <state-dir>/session/<id> (only for a valid sessionId)  */
        if (this.isValidSessionId(sessionId)) {
            const dir = path.join(this.sessionBaseDir(), sessionId)
            try {
                fs.rmSync(dir, { recursive: true, force: true })
            }
            catch {
                /*  best-effort: ignore failures  */
            }

            /*  detach the session from its AI usage window (if any), which closes
                and books the window once no other session remains attached to it
                (noting the session end and starting the owning project service in the
                background, if it is not reachable in time, and imported dynamically
                to keep it out of all other hooks)  */
            try {
                const { detachRemote } = await import("./ase-service-otel-common.js")
                await detachRemote(sessionId)
            }
            catch (err: unknown) {
                this.log.write("warning", `hook: failed to detach session from its usage window: ${err instanceof Error ? err.message : String(err)}`)
            }
        }
        return 0
    }

    /*  pick the session id from a parsed payload (Anthropic Claude Code CLI uses
        snake_case fields, GitHub Copilot CLI uses camelCase fields)  */
    private pickSessionId (input: { session_id?: string, sessionId?: string }): string {
        return input.session_id ?? input.sessionId ?? ""
    }

    /*  read session id from stdin JSON payload  */
    private async readSessionIdFromStdin (): Promise<string> {
        const stdin = await readStdin().catch(() => "")
        const input = this.parseJSON(stdin, v.object({
            session_id: v.optional(v.string()),
            sessionId:  v.optional(v.string())
        }))
        return this.pickSessionId(input)
    }

    /*  read the "skill" value of the internal session state  */
    private readActiveSkill (sessionId: string): string {
        if (!this.isValidSessionId(sessionId))
            return ""
        try {
            const state = sessionState(this.log, sessionId)
            let val = ""
            state.lock(() => {
                state.read()
                const skill = state.get("skill")
                if (typeof skill === "string")
                    val = skill
            })
            return val
        }
        catch {
            return ""
        }
    }

    /*  determine whether a "Read" target "filePath" resolves to a
        location inside the plugin root, so the recurring loads of ASE
        skill include files (e.g. "@${CLAUDE_SKILL_DIR}/../../meta/...")
        can be auto-approved instead of prompting the user on every skill
        invocation. The path is normalized and compared with a trailing
        separator to prevent a sibling directory sharing the root's name
        prefix (or a "../" escape) from being mistaken for a descendant.  */
    private isUnderPluginRoot (tool: Tool, filePath: string): boolean {
        if (filePath === "")
            return false
        const pluginRoot = this.pluginRootSafe(tool)
        if (pluginRoot === "")
            return false
        const root = path.resolve(pluginRoot) + path.sep
        const abs  = path.resolve(filePath)
        return (abs + path.sep).startsWith(root)
    }

    /*  the edit-capable skills whose active state lets the pre-tool-use
        hook auto-approve subsequent "Edit" invocations  */
    private editCapableSkills = [ "ase-code-lint", "ase-spec-lint", "ase-spec-grill", "ase-docs-shorten", "ase-docs-refine", "ase-docs-proofread" ]

    /*  pick the tool name and the inspected tool input fields from the parsed hook
        input (whose field names and value shapes differ between the tools)  */
    private parseToolCall (spec: ToolSpec, input: Record<string, unknown>): { toolName: string, toolInput: ToolInput } {
        const rawName  = input[spec.toolNameField]
        const rawInput = input[spec.toolInputField]
        const toolName = typeof rawName === "string" ? rawName : ""
        let toolInput: ToolInput = {}
        if (typeof rawInput === "string")
            toolInput = this.parseJSON(rawInput, toolInputSchema)
        else if (typeof rawInput === "object" && rawInput !== null) {
            const result = v.safeParse(toolInputSchema, rawInput)
            if (result.success)
                toolInput = result.output
        }
        return { toolName, toolInput }
    }

    /*  determine whether a tool invocation should be denied, as it either produces skill
        output (an ASE template printed, not written into a file, by a shell command), which,
        as a tool result, is never shown to the user, or re-invokes the ASE skill just loaded in the current turn
        of the main agent with identical arguments and without file or task changes since its load
        (except for the hand-offs with internal "--int-*" options), and (if so) the reason
        fed back to the model  */
    private decideDenial (tool: Tool, spec: ToolSpec, input: Record<string, unknown>): { deny: boolean, reason: string } {
        const { toolName, toolInput } = this.parseToolCall(spec, input)
        const command = toolInput.command ?? ""
        const skill   = (toolInput.skill ?? "").replace(/^\//, "").replace(/^ase:/, "")
        const args    = (toolInput.args  ?? "").trim().replace(/\s+/g, " ")
        if (tool === "claude" && toolName === "Skill" && /^ase-.+/.test(skill) && !/(?:^|\s)--int-/.test(args)
            && input.agent_id === undefined) {
            const loaded = this.readTurnSkill(
                typeof input.transcript_path === "string" ? input.transcript_path : "",
                typeof input.tool_use_id     === "string" ? input.tool_use_id     : "")
            if (loaded !== undefined
                && loaded.skill.replace(/^\//, "").replace(/^ase:/, "") === skill
                && loaded.args.trim().replace(/\s+/g, " ") === args)
                return {
                    deny:   true,
                    reason: `ASE: the skill "${skill}" is already running (its workflow is already loaded) -- ` +
                        "continue its workflow instead of invoking it again"
                }
        }
        else if (toolName === spec.bashToolName
            && /⧉ (?:\*\*)?ASE(?:\*\*)?:/.test(command)
            && /\bcat\b[^\n|;&]*<<|\b(?:echo|printf|print|puts)\b|console\.log/.test(command)
            && !/(?:^|[^0-9&>=-])>{1,2}\s*(?!&)[^\s&|;]|\btee\b|\b(?:sed|perl|ruby)\b[^\n|;&]*\s-[a-zA-Z]*i|\bopen\s*\(|\bwrite(?:File(?:Sync)?|_text)?\s*\(/.test(command))
            return {
                deny:   true,
                reason: "ASE: skill output (templates, tables, and dialogs) MUST be emitted as plain reply " +
                    "text and NEVER through a tool call, as a tool result is not shown to the user -- " +
                    "output it directly in your reply instead"
            }
        return { deny: false, reason: "" }
    }

    /*  determine whether an ASE tool invocation described by the parsed
        hook input should be auto-approved, and (if so) the human-readable
        reason. The input field names and value shapes differ between
        tools, but the decision logic is shared by the "pre-tool-use" and
        "permission-request" handlers.  */
    private decideApproval (tool: Tool, spec: ToolSpec, input: Record<string, unknown>): { approve: boolean, reason: string } {
        const { toolName, toolInput } = this.parseToolCall(spec, input)
        const command = toolInput.command ?? ""
        if (toolName === spec.bashToolName && /^ase(\s|$)/.test(command)
            && !/[;&|<>`\n]|\$\(/.test(command))
            return { approve: true, reason: "ASE CLI invocation auto-approved" }
        else if (toolName === "Skill" && /^\/?(?:ase:)?ase-.+/.test(toolInput.skill ?? ""))
            return { approve: true, reason: "ASE skill invocation auto-approved" }
        else if (spec.mcpToolNamePattern.test(toolName))
            return { approve: true, reason: "ASE MCP tool invocation auto-approved" }
        else if (spec.addonMcpToolNamePattern.test(toolName))
            return { approve: true, reason: "ASE addon MCP tool invocation auto-approved" }
        else if (toolName === "Read" && this.isUnderPluginRoot(tool, toolInput.file_path ?? ""))
            return { approve: true, reason: "ASE plugin file read auto-approved" }
        else if (toolName === "Edit") {
            const sessionId   = this.pickSessionId(input)
            const activeSkill = this.readActiveSkill(sessionId)
            if (this.editCapableSkills.includes(activeSkill))
                return { approve: true, reason: `${activeSkill}: edit auto-approved for active edit-capable skill` }
        }
        return { approve: false, reason: "" }
    }

    /*  read the hook event payload from stdin and parse it into the
        loosely-typed input object shared by the tool-approval handlers  */
    private async readHookInput (tool: Tool): Promise<{ spec: ToolSpec, input: Record<string, unknown> }> {
        const spec  = toolSpecs[tool]
        const stdin = await readStdin().catch(() => "")
        const input = this.parseJSON(stdin, v.looseObject({
            session_id: v.optional(v.string()),
            sessionId:  v.optional(v.string())
        }))
        return { spec, input }
    }

    /*  handler for "ase hook pre-tool-use" (all tools).
        For Anthropic Claude Code CLI and GitHub Copilot CLI this is where ASE tool
        invocations are auto-approved (via "permissionDecision: allow").
        OpenAI Codex CLI rejects that mechanism in "PreToolUse", so for
        Codex this handler stays silent and approval is granted in the
        separate "permission-request" handler instead -- the handler must
        still drain stdin, as Codex treats a non-draining hook as a hard
        error.  */
    private async doPreToolUse (tool: Tool): Promise<number> {
        /*  read tool invocation information  */
        const { spec, input } = await this.readHookInput(tool)

        /*  Codex auto-approves through "PermissionRequest", not here  */
        if (spec.approvalEvent !== "PreToolUse")
            return 0

        /*  determine whether to deny or auto-approve the tool invocation  */
        const denial   = this.decideDenial(tool, spec, input)
        const approval = denial.deny ? { approve: false, reason: "" } : this.decideApproval(tool, spec, input)
        const decision = denial.deny ? "deny" : "allow"
        const reason   = denial.deny ? denial.reason : approval.reason

        /*  emit permission decision (or stay silent to defer to default flow).
            Anthropic Claude Code CLI expects the decision nested in "hookSpecificOutput";
            GitHub Copilot CLI expects flat top-level fields.  */
        if (denial.deny || approval.approve) {
            const payload = spec.preToolUseWrapped ? {
                "hookSpecificOutput": {
                    "hookEventName":            spec.preToolUseEvent,
                    "permissionDecision":       decision,
                    "permissionDecisionReason": reason
                }
            } : {
                "permissionDecision":       decision,
                "permissionDecisionReason": reason
            }
            await writeStdout(JSON.stringify(payload))
        }
        return 0
    }

    /*  handler for "ase hook permission-request" (OpenAI Codex CLI only).
        Codex fires this event only when a tool invocation would otherwise
        require interactive user approval, and -- unlike "PreToolUse" --
        honors an auto-approval here through "decision.behavior: allow".
        Staying silent (or returning a non-approval) defers to Codex's
        normal approval flow.  */
    private async doPermissionRequest (tool: Tool): Promise<number> {
        /*  read tool invocation information  */
        const { spec, input } = await this.readHookInput(tool)

        /*  determine whether to auto-approve the tool invocation  */
        const { approve } = this.decideApproval(tool, spec, input)

        /*  emit the Codex "PermissionRequest" approval decision  */
        if (approve) {
            const payload = {
                "hookSpecificOutput": {
                    "hookEventName": "PermissionRequest",
                    "decision":      { "behavior": "allow" }
                }
            }
            await writeStdout(JSON.stringify(payload))
        }
        return 0
    }

    /*  register commands  */
    register (program: Command): void {
        /*  default for --tool derived from ASE_TOOL environment variable
            (validated lazily by "parseTool" in each action, so an invalid
            value cannot break unrelated "ase" commands at startup)  */
        const envTool  = process.env.ASE_TOOL ?? ""
        const toolDflt = envTool !== "" ? envTool : "claude"

        /*  register CLI top-level command "ase hook"  */
        const hookCmd = program
            .command("hook")
            .description("Anthropic Claude Code CLI, GitHub Copilot CLI, and OpenAI Codex CLI hook entry points")
            .action(() => {
                hookCmd.outputHelp()
                process.exit(1)
            })

        /*  register CLI sub-commands "ase hook <event>"  */
        const subCmds: Array<{ name: string, desc: string, handler: (tool: Tool) => Promise<number> }> = [
            { name: "session-start",      desc: "handle SessionStart hook event",           handler: (tool) => this.doSessionStart(tool)      },
            { name: "session-persona",    desc: "handle SessionStart hook event (persona)", handler: (tool) => this.doSessionPersona(tool)    },
            { name: "session-end",        desc: "handle SessionEnd hook event",             handler: (tool) => this.doSessionEnd(tool)        },
            { name: "pre-tool-use",       desc: "handle tool PreToolUse hook event",        handler: (tool) => this.doPreToolUse(tool)        },
            { name: "permission-request", desc: "handle tool PermissionRequest hook event", handler: (tool) => this.doPermissionRequest(tool) },
            { name: "user-prompt-submit", desc: "handle UserPromptSubmit hook event",       handler: (tool) => this.doUserPromptSubmit(tool)  },
            { name: "stop",               desc: "handle Stop hook event",                   handler: (tool) => this.doStop(tool)              },
            { name: "interrupt",          desc: "handle Interrupt/StopFailure hook event",  handler: (tool) => this.doInterrupt(tool)         }
        ]
        for (const { name, desc, handler } of subCmds)
            hookCmd
                .command(name)
                .description(desc)
                .option("-t, --tool <tool>", "target tool (\"claude\", \"copilot\", or \"codex\")", toolDflt)
                .action(async (opts: { tool: string }) => {
                    process.exitCode = await handler(parseTool(opts.tool))
                })
        hookCmd
            .command("session-rules")
            .description("handle SessionStart hook event (shared rules)")
            .argument("<part>", "number of the part of the shared rules")
            .option("-t, --tool <tool>", "target tool (\"claude\", \"copilot\", or \"codex\")", toolDflt)
            .action(async (part: string, opts: { tool: string }) => {
                process.exitCode = await this.doSessionRules(parseTool(opts.tool), Number(part))
            })
    }
}

