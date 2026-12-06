/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import path                              from "node:path"
import fs                                from "node:fs"
import os                                from "node:os"

import YAML, { isScalar }                from "yaml"
import writeFileAtomic                   from "write-file-atomic"

import type Log                          from "./ase-lib-log.js"
import type { LogLevel }                 from "./ase-lib-log.js"
import { isLocal }                       from "./ase-lib-server-cli.js"
import { Config }                        from "./ase-config-core.js"
import { projectRoot }                   from "./ase-config-scope.js"
import { configSchema }                  from "./ase-config-schema.js"
import { parseRelayURL, redactURL }      from "./ase-agent-relay-client.js"
import { relayTls }                      from "./ase-agent-relay-server-cli.js"
import { flattenDefinition, followupTokens, definitionInCode, builtinKinds } from "./ase-agent-definition-loader.js"
import type { ResolvedDefinition }       from "./ase-agent-definition-core.js"
import { agentKindsDiscovered, AgentOfDefinition } from "./ase-agent-runtime-engine.js"
import type { DefinedAgent }             from "./ase-agent-runtime-engine.js"
import { processDir, readState, stateAlive, validateName, agentDefaults } from "./ase-agent-process.js"
import { skillsDir, shimDir, skillHint, skillFront } from "./ase-alias-core.js"
import { parseTool }                     from "./ase-setup-common.js"
import type { Tool }                     from "./ase-setup-common.js"
import type { ProcessState }             from "./ase-agent-process.js"

/*  the available agent kinds, each with the creation of a fresh agent  */
export type AgentKinds = Map<string, () => DefinedAgent>

/*  the options of the section "fleet" (those of "ase agent fleet start"), of the section
    "relay" (those of "ase agent relay start"), and of the section "default" (shared by all
    agents, and applied to an agent only if it supports them)  */
const fleetKeys   = [ "foreground" ]
const relayKeys   = [ "address", "port", "token", "cors", "tls-cert", "tls-key" ]
const defaultKeys = [ "tool", "model", "advisor", "parallel", "timeout", "budget", "repo", "tempdir", "agent-relay" ]

/*  the options not allowed in the section of an agent, as the fleet decides on them  */
const deniedKeys = [ "name", "one-shot", "foreground", "help" ]

/*  the agent relay of a fleet: its "ase agent relay start" options, the token to pass to
    it through the environment (or null to leave its resolution to the agent relay), and
    whether the agents skip the verification of its certificate  */
type FleetRelay = {
    args:     string[]
    token:    string | null
    insecure: boolean
}

/*  the validated configuration of a fleet: whether it runs in the foreground, its
    agent relay (or null without one), and the names, kinds, and options of its agents  */
export type FleetPlan = {
    foreground: boolean
    relay:      FleetRelay | null
    agents:     { name: string, kind: string, args: string[], inCode: boolean }[]
}

/*  the process state of a running fleet: its configuration file, when it loaded it (in ms since the
    epoch, unknown for a fleet of an older version), whether all its members completed their initial
    startup, and the kind, process id (null while awaiting its restart), start time of its process
    (once known, else empty), and number of restarts of each member  */
export type FleetState = ProcessState & {
    config:  string
    loaded?: number
    ready:   boolean
    members: Record<string, { kind: string, pid: number | null, start?: string, restarts: number }>
}

/*  a configuration section of options  */
type Section = Record<string, unknown>
const isSection = (value: unknown): value is Section =>
    value !== null && typeof value === "object" && !Array.isArray(value)

/*  whether an option is given in a configuration section (where "false" or an empty value omits it)  */
const given = (values: Section, key: string): boolean =>
    values[key] !== undefined && values[key] !== null && values[key] !== false

/*  the command-line arguments of the options of a configuration section, given by
    their long option names, where "true" enables a flag, "false" or an empty value
    omits an option, a list of values repeats an option, the map "params" repeats
    the option "--params <name>=<value>" per parameter, and the list "followup" of
    follow-up objects gives the options "--followup-<field>" per field  */
const sectionArgs = (section: string, values: Section): string[] =>
    Object.entries(values).flatMap(([ key, value ]) => {
        if (!/^[a-z][a-z0-9-]*$/.test(key))
            throw new Error(`fleet: section "${section}": invalid option name "${key}"`)
        if (value === false || value === null)
            return []
        if (value === true)
            return [ `--${key}` ]
        if (key === "followup")
            return followupTokens(value, `fleet: section "${section}"`, "").flatMap((token) => {
                const i = token.indexOf("=")
                return [ `--followup-${token.slice(0, i)}`, token.slice(i + 1) ]
            })
        if (key === "params" && isSection(value))
            return Object.entries(value).flatMap(([ name, item ]) => {
                if (item === null || item === undefined)
                    return []
                if (typeof item !== "string" && typeof item !== "number" && typeof item !== "boolean")
                    throw new Error(`fleet: section "${section}": invalid value of parameter "${name}"`)
                return [ `--${key}`, `${name}=${String(item)}` ]
            })
        return (Array.isArray(value) ? value : [ value ]).flatMap((item: unknown) => {
            if (typeof item !== "string" && typeof item !== "number")
                throw new Error(`fleet: section "${section}": invalid value of option "${key}"`)
            return [ `--${key}`, String(item) ]
        })
    })

/*  the resolved agent of a configuration section: its kind, its command-line arguments, its
    mode, agent tool, and parallelism, and its resolved definition (null if the definition is
    in code, which is not run when resolving without <code>)  */
type ResolvedAgent = {
    kind:     string
    args:     string[]
    mode:     string
    tool:     string
    parallel: string
    def:      ResolvedDefinition | null
}

/*  the agent relay of a fleet by the options <values> of its section "relay"
    (completed in place by the configured agent relay)  */
const relayPlan = (log: Log, values: Section): FleetRelay => {
    /*  read the configured agent relay URL and token  */
    const cfg = new Config("config", configSchema, log)
    cfg.read()
    const scoped = (key: string): string | null => {
        const entry = cfg.getScoped(key)
        return entry !== undefined ? String(isScalar(entry.value) ? entry.value.value : entry.value) : null
    }

    /*  let the options "address", "port", and "token" not given fall back to those of
        the configured "project.relay.url" (if it addresses this host), so the agent
        relay serves exactly the URL the task boards follow (where a deviating option
        is warned about), and let it decide on HTTP or HTTPS  */
    let token: string | null = null
    let insecure = false
    let secure: boolean | null = null
    const configured = scoped("project.relay.url")
    if (configured !== null) {
        const label = redactURL(configured)
        const spec  = parseRelayURL(configured)
        const host  = spec.url.hostname.replace(/^\[|\]$/g, "")
        if (!isLocal(host))
            log.write("warning", `fleet: configured "project.relay.url" "${label}" ` +
                "addresses no local address -- not adopted by the agent relay of the fleet " +
                "(the task boards following it will not see the agents of the fleet)")
        else {
            const deviates = (key: string) =>
                log.write("warning", `fleet: section "relay": option "${key}" deviates ` +
                    `from the configured "project.relay.url" "${label}" ` +
                    "(the task boards following it will not see the agents of the fleet)")
            if (!given(values, "address"))
                values.address = host
            else if (![ host, "0.0.0.0", "::" ].includes(String(values.address)))
                deviates("address")
            if (!given(values, "port"))
                values.port = spec.url.port
            else if (String(values.port) !== spec.url.port)
                deviates("port")
            if (!given(values, "token")) {
                const env = process.env.ASE_AGENT_RELAY_TOKEN
                token = spec.embedded ?? (env !== undefined && env !== "" ? env : scoped("project.relay.token"))
            }
            if (!spec.secure && given(values, "tls-cert"))
                deviates("tls-cert")
            insecure = spec.insecure
            secure   = spec.secure
        }
    }

    /*  let the options "tls-cert" and "tls-key" not given fall back to the configured
        "project.relay.crt" and "project.relay.key" (as the agent relay itself would),
        where an adopted "project.relay.url" selecting HTTPS requires both  */
    const tls = relayTls(cfg)
    if (!given(values, "tls-cert") && tls.cert !== null)
        values["tls-cert"] = tls.cert
    if (!given(values, "tls-key") && tls.key !== null)
        values["tls-key"] = tls.key
    if (secure === true && (!given(values, "tls-cert") || !given(values, "tls-key")))
        throw new Error("fleet: configured \"project.relay.url\" selects HTTPS, but no TLS certificate and key " +
            "(set the options \"tls-cert\" and \"tls-key\" of the section \"relay\", " +
            "or \"project.relay.crt\" and \"project.relay.key\")")
    return { args: sectionArgs("relay", values), token, insecure }
}

/*  resolve the agent of the section <name> of the configuration file <file> with the options
    <value> of the section (including its optional "kind"), where <defaults> are the options of
    the section "default" and <relay> tells whether the section "relay" exists: validate
    its options by parsing them with the "start" command of a fresh agent, and resolve its
    definition, where a definition in code (a TypeScript or JavaScript file) is resolved only
    with <code>, as loading it runs the code of the project or the user  */
const resolveAgent = async (kinds: AgentKinds, file: string, name: string, value: unknown,
    defaults: Section, relay: boolean, code: boolean): Promise<ResolvedAgent> => {
    if (value !== null && value !== undefined && !isSection(value))
        throw new Error(`fleet: section "${name}" carries no options`)
    const names = [ ...kinds.keys() ]
    const { kind = name, ...options } = isSection(value) ? value : {}
    if (typeof kind !== "string" || !kinds.has(kind))
        throw new Error(`fleet: section "${name}": unknown agent kind "${String(kind)}" ` +
            `(expected ${names.map((k) => `"${k}"`).join(", ")})`)
    validateName(name, kind, names)

    /*  the options of the definition of an agent can be nested by group, and the
        definition file of an ad-hoc agent (but not a built-in definition) and the
        working copy of the agent tool are relative to the configuration file  */
    const values = flattenDefinition(options, `fleet: section "${name}"`)
    if (typeof values.definition === "string" && !values.definition.startsWith("builtin:"))
        values.definition = path.resolve(path.dirname(file), values.definition)
    if (typeof values.cwd === "string")
        values.cwd = path.resolve(path.dirname(file), values.cwd)
    for (const key of [ ...deniedKeys, ...(relay ? [ "agent-relay" ] : []) ])
        if (given(values, key))
            throw new Error(`fleet: section "${name}": option "${key}" not allowed in a fleet` +
                (key === "agent-relay" ? " with the section \"relay\"" : ""))
    const agent  = kinds.get(kind)!()
    const cmd    = agent.command()
    const known  = new Set(cmd.options.map((option) => option.long))
    const shared = Object.fromEntries(Object.entries(defaults).filter(([ key ]) => known.has(`--${key}`)))
    const args   = [ ...sectionArgs("default", shared), ...sectionArgs(name, values),
        ...(name !== kind ? [ "--name", name ] : []) ]
    cmd.configureOutput({ writeOut: () => {}, writeErr: () => {} })
    try {
        cmd.parse(args, { from: "user" })
    }
    catch (err: unknown) {
        throw new Error(`fleet: section "${name}": ` +
            `${(err instanceof Error ? err.message : String(err)).replace(/^error: /, "")}`, { cause: err })
    }

    /*  the resolved definition of the agent, validating it  */
    const opts     = cmd.opts<{ definition?: unknown, tool?: unknown, parallel?: unknown }>()
    const tool     = typeof opts.tool === "string" && opts.tool !== "" ? opts.tool : agentDefaults().tool
    const parallel = String(opts.parallel ?? "")
    const spec     = agent instanceof AgentOfDefinition ? agent.file :
        typeof opts.definition === "string" ? opts.definition : ""
    if (!code && spec !== "" && definitionInCode(spec))
        return { kind, args, mode: "", tool, parallel, def: null }
    try {
        const { def, identity } = await agent.definition(cmd.opts(), name)
        return { kind, args, mode: identity.mode, tool, parallel, def }
    }
    catch (err: unknown) {
        throw new Error(`fleet: section "${name}": ` +
            `${(err instanceof Error ? err.message : String(err)).replace(/^agent: /, "")}`, { cause: err })
    }
}

/*  parse the configuration file (or the configuration <text> of it) into its sections  */
const parseFleet = (file: string, text?: string): Section => {
    let data: unknown
    try {
        data = YAML.parse(text ?? fs.readFileSync(file, "utf8"))
    }
    catch (err: unknown) {
        throw new Error(`fleet: cannot read configuration "${file}": ` +
            `${err instanceof Error ? err.message : String(err)}`, { cause: err })
    }
    if (!isSection(data))
        throw new Error(`fleet: configuration "${file}" carries no sections`)
    return data
}

/*  load and validate the configuration file (or the configuration <text> of it), where the
    options of each agent are validated by parsing them with the "start" command of a fresh
    agent, and its definition is resolved (a definition in code only unless <code> is false)  */
export const loadFleet = (log: Log, kinds: AgentKinds, file: string,
    { text, code = true }: { text?: string, code?: boolean } = {}): Promise<FleetPlan> =>
    planFleet(log, kinds, file, parseFleet(file, text), code)

/*  validate the sections <data> of the configuration file <file> and plan the fleet  */
const planFleet = async (log: Log, kinds: AgentKinds, file: string, data: Section,
    code: boolean): Promise<FleetPlan> => {
    const section = (name: string, keys?: string[]): Section => {
        const value = data[name]
        if (value === null || value === undefined)
            return {}
        if (!isSection(value))
            throw new Error(`fleet: section "${name}" carries no options`)
        for (const key of Object.keys(value))
            if (keys !== undefined && !keys.includes(key))
                throw new Error(`fleet: section "${name}": unsupported option "${key}" ` +
                    `(expected ${keys.map((k) => `"${k}"`).join(", ")})`)
        return value
    }

    /*  the options of the fleet itself  */
    const fleet = section("fleet", fleetKeys)
    const foreground = fleet.foreground ?? false
    if (typeof foreground !== "boolean")
        throw new Error("fleet: section \"fleet\": invalid value of option \"foreground\" (expected a boolean)")

    /*  the default options of the agents  */
    const defaults = section("default", defaultKeys)

    /*  the options of the agent relay  */
    let relay: FleetRelay | null = null
    if (Object.hasOwn(data, "relay")) {
        const values = { ...section("relay", relayKeys) }
        if (given(defaults, "agent-relay"))
            throw new Error("fleet: section \"default\": option \"agent-relay\" not allowed with the section \"relay\"")

        relay = relayPlan(log, values)
    }

    /*  the agents, named by their sections  */
    const agents: FleetPlan["agents"] = []
    const serial = new Map<string, string>()
    for (const name of Object.keys(data)) {
        if (name === "fleet" || name === "relay" || name === "default")
            continue
        const { kind, args, def } = await resolveAgent(kinds, file, name, data[name], defaults, relay !== null, code)
        agents.push({ name, kind, args, inCode: def === null })

        /*  the tag of an agent processing tasks serially only  */
        const tag   = def?.serial === true ? def.tag.name : ""
        const other = serial.get(tag)
        if (tag !== "" && other !== undefined)
            throw new Error(`fleet: sections "${other}" and "${name}" both process the tasks of tag ` +
                `"${tag}" serially only -- cannot run both`)
        if (tag !== "")
            serial.set(tag, name)
    }
    if (agents.length === 0)
        throw new Error(`fleet: configuration "${file}" defines no agents`)

    /*  an agent of a built-in kind processing tasks serially only cannot be run multiple
        times (even with different tags, e.g. as merging into the same target branches)  */
    for (const [ kind, create ] of kinds) {
        const count = agents.filter((agent) => agent.kind === kind).length
        if (count > 1 && create().serialOnly)
            throw new Error(`fleet: ${kind} processes tasks serially only -- cannot run ${count} agents of it`)
    }
    return { foreground, relay, agents }
}

/*  the process state file of the fleet, and the default configuration file of the project  */
export const fleetStateFile = (): string =>
    path.join(processDir(), "fleet.yaml")
export const fleetFile = (): string =>
    path.join(path.dirname(processDir()), "fleet.yaml")

/*  the state of the fleet if it is running, else null  */
export const fleetStatus = async (): Promise<FleetState | null> => {
    const state = readState<FleetState>(fleetStateFile())
    return state !== null && await stateAlive(state) ? state : null
}

/*  the sections of a configuration file, which are no agents  */
const reserved = [ "fleet", "relay", "default" ]

/*  an inactive agent section of a configuration file: a commented-out section (as written by
    "ase agent fleet init"), given by its name, its lines from <from> up to <to> (exclusive),
    and its options  */
export type InactiveSection = { name: string, from: number, to: number, options: unknown }

/*  find the inactive agent sections in the <lines> of a configuration file: a line "#<name>:"
    (optionally followed by a comment) at column 0 with the following lines starting with "#"
    and a blank or nothing, which, without their leading "#", have to be a mapping of just this
    section, whose value is null or a mapping, with a name resp. "kind" of one of the agent <kinds>
    (as a prose comment like "#note:" is none)  */
export const inactiveSections = (lines: string[], kinds: AgentKinds): InactiveSection[] => {
    const found: InactiveSection[] = []
    for (let from = 0; from < lines.length; from++) {
        const m = /^#([A-Za-z0-9][A-Za-z0-9_-]*):[ \t]*(?:#.*)?$/.exec(lines[from])
        if (m === null)
            continue
        let to = from + 1
        while (to < lines.length && /^#(\s|$)/.test(lines[to]))
            to++
        try {
            const data: unknown = YAML.parse(lines.slice(from, to).map((line) => line.slice(1)).join("\n"))
            if (!isSection(data) || Object.keys(data).length !== 1 || !Object.hasOwn(data, m[1]))
                continue
            const options = data[m[1]]
            if (options !== null && !isSection(options))
                continue
            const kind = isSection(options) && typeof options.kind === "string" ? options.kind : m[1]
            if (kinds.has(kind)) {
                found.push({ name: m[1], from, to, options })
                from = to - 1
            }
        }
        catch (_err) {
            /*  no inactive section  */
        }
    }
    return found
}

/*  a prompt an agent runs: its skill (if any) with its arguments, and the argument hint of
    the skill (empty without one or if not looked up, or null if the skill is not found)  */
export type FleetPrompt = { name: "prompt" | "followup", skill: string, args: string, hint: string | null }

/*  an agent of a configuration file: its name, kind, section (active, inactive, or none for an
    agent kind not configured at all), mode, whether its definition is in code (and hence not
    resolved), parallelism, model, operation (title and description), parameters (each with
    its value, default, description, and allowed values), prompts, and the error resolving its
    definition (else null)  */
export type FleetAgent = {
    name:        string
    kind:        string
    section:     "active" | "inactive" | "none"
    mode:        string
    code:        boolean
    parallel:    string
    model:       string
    title:       string
    description: string
    params:      { name: string, value: string, default: string, desc: string, allow: string[] }[]
    prompts:     FleetPrompt[]
    error:       string | null
}

/*  the state of the fleet configuration: its file, whether it exists, the error validating it
    as a whole (else null), whether the fleet runs, whether the file changed since the fleet
    loaded it (only for a fleet run with this file), the host name the agents report and the
    process id of each agent member of the running fleet (null while awaiting its restart),
    and its agents (of its active and inactive sections, and of the agent kinds not configured
    at all)  */
export type FleetView = {
    file:    string
    exists:  boolean
    error:   string | null
    running: boolean
    changed: boolean
    host:    string
    members: Record<string, number | null>
    agents:  FleetAgent[]
    restarting: boolean
    failure: string | null
}

/*  the skill <name> (optionally prefixed with its plugin "ase:") run by an agent of the agent tool
    <tool>, looked up in the bundled skills of ASE, the skills of the project, and the skills of
    the user: its name and skills directory, or null if the skill is not found  */
const skillDirOf = (name: string, tool: string): { skill: string, dir: string } | null => {
    const skill = name.replace(/^ase:/, "")
    let agentTool: Tool
    try {
        agentTool = parseTool(tool)
    }
    catch (_err) {
        return null
    }
    for (const dir of [ skillsDir(), shimDir("project", agentTool), shimDir("user", agentTool) ])
        if (dir !== null && /^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(skill)
            && fs.existsSync(path.join(dir, skill, "SKILL.md")))
            return { skill, dir }
    return null
}

/*  the argument hint of the skill <name> run by an agent of the agent tool <tool> (see
    "skillDirOf"), where it is empty without a hint, and null if the skill is not found  */
const skillHintOf = (name: string, tool: string): string | null => {
    const found = skillDirOf(name, tool)
    if (found === null)
        return null
    try {
        return skillHint(found.skill, found.dir)
    }
    catch (_err) {
        return ""
    }
}

/*  describe the agent of the section <name> of the configuration <file>, where an agent
    failing to resolve is described by its error alone, and the argument hints of its prompts
    are looked up only for a configured section of a valid configuration (<hints>)  */
const describe = async (kinds: AgentKinds, file: string, name: string, section: FleetAgent["section"],
    value: unknown, defaults: Section, relay: boolean, hints: boolean): Promise<FleetAgent> => {
    const kind  = isSection(value) && typeof value.kind === "string" ? value.kind : name
    const agent = {
        name, kind, section, mode: "", code: false, parallel: "", model: "", title: "", description: "",
        params: [], prompts: []
    }
    try {
        const { mode, tool, parallel, def } = await resolveAgent(kinds, file, name, value, defaults, relay, false)
        if (def === null)
            return { ...agent, mode, code: true, parallel, error: null }
        const prompts = [
            { name: "prompt" as const, skill: def.prompt.skill, args: def.prompt.template.source },
            ...def.followup.map((f) => ({ name: "followup" as const, skill: f.skill, args: f.template.source }))
        ]
        const params = Object.entries(def.params).map(([ param, value ]) => {
            const decl = def.decls[param]
            const text = { default: decl?.default ?? "", desc: decl?.desc ?? "" }
            return { name: param, value, ...text, allow: decl?.allow ?? [] }
        })
        return {
            ...agent, mode, parallel, model: def.model.spec, title: def.title, description: def.description,
            error: null, params,
            prompts: prompts.map((p) => ({ ...p, hint: hints && p.skill !== "" ? skillHintOf(p.skill, tool) : "" }))
        }
    }
    catch (err: unknown) {
        return { ...agent, error: err instanceof Error ? err.message : String(err) }
    }
}

/*  a logger writing every message of <log> at the debug level only (the board computes the
    configuration of the fleet again on every change, so its messages must not be repeated)  */
const quietly = (log: Log): Log => {
    const write = (_level: LogLevel, msg: string) => log.write("debug", msg)
    return Object.assign(Object.create(log) as Log, { write })
}

/*  the state of the configuration of the fleet of the project  */
export const fleetState = async (log: Log): Promise<FleetView> => {
    const quiet   = quietly(log)
    const kinds   = agentKindsDiscovered(quiet)
    const running = await fleetStatus()
    const file    = fleetFile()
    const exists  = fs.existsSync(file)

    /*  the sections of the file (none for an unreadable or invalid file) and its validation  */
    let text  = ""
    let root: Section = {}
    let error: string | null = null
    if (exists)
        try {
            text = fs.readFileSync(file, "utf8")
            root = parseFleet(file, text)
            await planFleet(quiet, kinds, file, root, false)
        }
        catch (err: unknown) {
            error = err instanceof Error ? err.message : String(err)
        }
    const defaults = isSection(root.default) ? root.default : {}
    const relay    = Object.hasOwn(root, "relay")
    const active   = Object.keys(root).filter((name) => !reserved.includes(name))
    const entries  = [
        ...active.map((name) => ({ name, section: "active" as const, options: root[name] })),
        ...inactiveSections(text.split(/\r?\n/), kinds)
            .filter((inactive) => !reserved.includes(inactive.name) && !active.includes(inactive.name))
            .map((inactive) => ({ name: inactive.name, section: "inactive" as const, options: inactive.options }))
    ]
    const agents: FleetAgent[] = []
    for (const entry of entries)
        agents.push(await describe(kinds, file, entry.name, entry.section, entry.options, defaults, relay,
            error === null))
    const used = new Set(agents.map((agent) => agent.kind))
    for (const kind of [ ...kinds.keys() ].filter((k) => k !== "adhoc" && !used.has(k)).sort())
        agents.push(await describe(kinds, file, kind, "none", {}, {}, false, false))

    /*  the agent members of the running fleet, and whether the configuration changed since it
        loaded it (not told for a fleet run with another file, which the board does not manage)  */
    const members = Object.fromEntries(Object.entries(running?.members ?? {})
        .filter(([ , member ]) => member.kind !== "relay").map(([ name, member ]) => [ name, member.pid ]))
    const loaded  = running?.config === file ? running.loaded : undefined
    const mtime   = fs.statSync(file, { throwIfNoEntry: false })?.mtimeMs
    const changed = loaded !== undefined && mtime !== undefined && mtime > loaded
    return {
        file, exists, error, running: running !== null, changed, host: os.hostname(), members, agents,
        restarting: launch.restarting, failure: launch.failure
    }
}

/*  the lines of the active agent section <name> in the <lines> of a configuration file: from its
    line "<name>:" up to the next one starting at column 0 (exclusive), without its trailing blank
    lines, or null if there is no such line  */
const activeSection = (lines: string[], name: string): { from: number, to: number } | null => {
    const from = lines.findIndex((line) => line.startsWith(`${name}:`) && /^(\s|$)/.test(line.slice(name.length + 1)))
    if (from < 0)
        return null
    let to = from + 1
    while (to < lines.length && !/^\S/.test(lines[to]))
        to++
    while (lines[to - 1].trim() === "")
        to--
    return { from, to }
}

/*  activate (resp. with <active> false deactivate) the agent section <name> in the configuration
    <text>, preserving every comment: deactivating comments out the block of the section (its line
    "<name>:" and the following lines up to the next one starting at column 0, without its trailing
    blank lines, where a blank line within it becomes a bare "#" or "#" plus its spaces), activating
    uncomments the block of the inactive section by removing one leading "#" per line (so both are
    lossless), or appends a section of the agent kind <name> not configured yet (with a comment of
    its <title>), where the line break of the text is kept, and a section deactivated is refused
    unless it is one inactive section starting exactly at its line (given the agent <kinds>)  */
export const toggleSection = (kinds: AgentKinds, text: string, name: string, active: boolean, title = ""): string => {
    const eol   = text.includes("\r\n") ? "\r\n" : "\n"
    const lines = text.split(/\r?\n/)
    if (active) {
        const inactive = inactiveSections(lines, kinds).find((section) => section.name === name)
        if (inactive === undefined) {
            const body    = text === "" || text.endsWith("\n") ? text : `${text}${eol}`
            const comment = title !== "" ? `#   ${title}${eol}` : ""
            return `${body}${body !== "" ? eol : ""}${comment}${name}:${eol}    parallel:       1${eol}`
        }
        for (let i = inactive.from; i < inactive.to; i++)
            lines[i] = lines[i].slice(1)
        return lines.join(eol)
    }
    const found = activeSection(lines, name)
    if (found === null)
        throw new Error(`fleet: no active section "${name}"`)
    const { from, to } = found
    for (let i = from; i < to; i++)
        lines[i] = `#${lines[i]}`
    if (!inactiveSections(lines, kinds).some((section) => section.name === name && section.from === from))
        throw new Error(`fleet: section "${name}" cannot be deactivated ` +
            "(only a block section followed by a blank line can)")
    return lines.join(eol)
}

/*  a refused change of the fleet configuration resp. start of the fleet, with its reason: an
    unknown agent, a conflict with the current configuration resp. state, or an invalid
    configuration  */
export class FleetRefusal extends Error {
    constructor (public reason: "unknown" | "conflict" | "invalid", message: string) {
        super(message)
    }
}

/*  the changes of the fleet configuration (and the start of the fleet) run one after the other,
    as each reads, checks, and writes it (resp. starts the fleet)  */
let changing: Promise<void> = Promise.resolve()
export const exclusively = <T>(change: () => Promise<T>): Promise<T> => {
    const run = changing.then(change)
    changing  = run.then(() => {}, () => {})
    return run
}

/*  activate (resp. with <active> false deactivate) the agent <name> in the configuration of the
    fleet (see "toggleSection"), but only if the changed configuration is valid and unchanged
    otherwise meanwhile, else refusing the change  */
export const setAgentActive = (log: Log, name: string, active: boolean): Promise<void> => {
    return exclusively(async () => {
        const quiet  = quietly(log)
        const kinds  = agentKindsDiscovered(quiet)
        const file   = fleetFile()
        const text   = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : ""
        let data: unknown
        try {
            data = YAML.parse(text)
        }
        catch (err: unknown) {
            throw new FleetRefusal("invalid", `fleet: cannot read configuration "${file}": ` +
                `${err instanceof Error ? err.message : String(err)}`)
        }
        if (reserved.includes(name))
            throw new FleetRefusal("unknown", `fleet: no agent "${name}"`)
        const section  = isSection(data) && Object.hasOwn(data, name)
        const inactive = inactiveSections(text.split(/\r?\n/), kinds).filter((s) => s.name === name)
        if (section === active)
            return
        if (inactive.length > (active ? 1 : 0))
            throw new FleetRefusal("conflict", `fleet: agent "${name}" has multiple commented-out sections`)
        if (active && inactive.length === 0 && (name === "adhoc" || !kinds.has(name)))
            throw new FleetRefusal("unknown", `fleet: no agent "${name}"`)

        /*  the title of an agent kind not configured yet, for the comment of its new section  */
        const title = active && inactive.length === 0 ?
            await resolveAgent(kinds, file, name, {}, {}, false, false)
                .then((agent) => agent.def?.title ?? "", () => "") : ""
        let changed: string
        try {
            changed = toggleSection(kinds, text, name, active, title)
            await loadFleet(quiet, kinds, file, { text: changed, code: false })
        }
        catch (err: unknown) {
            throw new FleetRefusal("invalid", err instanceof Error ? err.message : String(err))
        }
        if ((fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "") !== text)
            throw new FleetRefusal("conflict", "fleet: configuration changed meanwhile")
        fs.mkdirSync(path.dirname(file), { recursive: true })
        await writeFileAtomic(file, changed)
    })
}

/*  a source of the definition of an agent: its label and its text  */
export type FleetSource = { label: string, text: string }

/*  the sources of the definition of the agent <name> (a section of the configuration of the fleet,
    active or inactive, else an agent kind not configured), refusing an unknown one: the raw lines
    of its section, the definition of its kind (the raw text of the definition file, the definition
    of a built-in kind as YAML, or the note that it is in code), and the frontmatter of the skill
    of its prompt, each only if available  */
export const fleetDefinition = async (log: Log, name: string): Promise<FleetSource[]> => {
    const quiet = quietly(log)
    const kinds = agentKindsDiscovered(quiet)
    const file  = fleetFile()
    const text  = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : ""
    const lines = text.split(/\r?\n/)
    let root: Section = {}
    try {
        root = parseFleet(file, text)
    }
    catch (_err) {
        /*  no sections  */
    }

    /*  the section of the agent (with its lines), and its kind  */
    const active   = Object.hasOwn(root, name)
    const inactive = inactiveSections(lines, kinds).find((section) => section.name === name)
    const options  = active ? root[name] : inactive?.options
    const found    = active ? activeSection(lines, name) : inactive ?? null
    const kind     = isSection(options) && typeof options.kind === "string" ? options.kind : name
    if (reserved.includes(name) || !kinds.has(kind) || (name === "adhoc" && found === null))
        throw new FleetRefusal("unknown", `fleet: no agent "${name}"`)
    const sources: FleetSource[] = []
    if (found !== null) {
        /*  without the trailing bare comment lines of an inactive section, and without the
            token of an agent relay URL  */
        const section = lines.slice(found.from, found.to)
        if (!active)
            while (section.length > 0 && /^#\s*$/.test(section[section.length - 1]))
                section.pop()
        const redacted = section.map((line) =>
            line.replace(/((?:^|[\s{,#])["']?agent-relay["']?\s*:\s*["']?)([^\s,}"']+)/g,
                (_m, head: string, url: string) => head + redactURL(url)))
        sources.push({ label: `${path.basename(file)} › ${name}`, text: redacted.join("\n") })
    }

    /*  the definition of the kind  */
    const agent   = kinds.get(kind)!()
    const builtin = builtinKinds.find((spec) => spec.kind === kind)
    if (agent instanceof AgentOfDefinition) {
        const base = projectRoot()
        const rel  = base !== null ? path.relative(base, agent.file) : agent.file
        sources.push({
            label: `kind ${kind} · ${rel.startsWith("..") ? agent.file : rel}`,
            text:  definitionInCode(agent.file) ? `defined in code: ${agent.file}` : fs.readFileSync(agent.file, "utf8")
        })
    }
    else if (builtin !== undefined) {
        const given = isSection(options) ? options.mode : undefined
        const mode  = typeof given === "string" && Object.hasOwn(builtin.modes, given) ? given : builtin.mode
        const multi = Object.keys(builtin.modes).length > 1
        sources.push({
            label: `kind ${kind} · built-in${multi ? ` (${mode})` : ""}`,
            text:  YAML.stringify(builtin.modes[mode],
                (_key, value: unknown) => typeof value === "function" ? "(code)" : value, { lineWidth: 0 })
        })
    }

    /*  the frontmatter of the skill of the prompt  */
    const defaults = isSection(root.default) ? root.default : {}
    const resolved = await resolveAgent(kinds, file, name, options, defaults, Object.hasOwn(root, "relay"), false)
        .catch(() => null)
    const skill    = resolved?.def?.prompt.skill ?? ""
    const dir      = skill !== "" && resolved !== null ? skillDirOf(skill, resolved.tool) : null
    const front    = dir !== null ? skillFront(dir.skill, dir.dir) : null
    if (dir !== null && front !== null)
        sources.push({ label: `skill ${dir.skill}`, text: front })
    return sources
}

/*  the state of the start of the fleet by the board: whether a restart is in progress (which runs
    in the background), and the failure of the last start or restart (until the next one
    succeeds), changes of which are reported to the listeners (the watchers of the fleet)  */
const launch: { restarting: boolean, failure: string | null } = { restarting: false, failure: null }
const launchListeners = new Set<() => void>()
export const setLaunch = (change: Partial<typeof launch>): void => {
    Object.assign(launch, change)
    for (const listener of launchListeners)
        listener()
}
export const onLaunchChange = (listener: () => void): (() => void) => {
    launchListeners.add(listener)
    return () => { launchListeners.delete(listener) }
}

/*  the file the output of the restart of the fleet by the board goes to (as the restart must not
    write into pipes of the service, which can stop meanwhile)  */
export const fleetRestartLog = (): string => {
    fs.mkdirSync(processDir(), { recursive: true })
    return path.join(processDir(), "fleet-restart.log")
}

/*  prepare the <action> "start" resp. "restart" of the fleet with the configuration file of the
    project (see "fleetFile"), and return that file and whether an agent has a definition in code
    (which is checked by the start only), refusing an action not matching the state of the fleet
    (as a start leaves a running fleet alone), a fleet run with another configuration file (which
    the board does not manage), a configuration running the fleet in the foreground (which would
    run in the request), a restart in progress, and an invalid configuration  */
export const fleetStart = async (log: Log, action: "start" | "restart"):
Promise<{ file: string, inCode: boolean }> => {
    const file    = fleetFile()
    const running = await fleetStatus()
    if (launch.restarting)
        throw new FleetRefusal("conflict", "fleet: a restart of the fleet is in progress")
    if ((running !== null) !== (action === "restart"))
        throw new FleetRefusal("conflict",
            `fleet: cannot ${action} the fleet while it ${running !== null ? "runs" : "does not run"}`)
    if (running !== null && running.config !== file)
        throw new FleetRefusal("conflict", "fleet: the running fleet uses the configuration file " +
            `"${running.config}", which the board does not manage`)
    let plan: FleetPlan
    try {
        const quiet = quietly(log)
        plan = await loadFleet(quiet, agentKindsDiscovered(quiet), file, { code: false })
    }
    catch (err: unknown) {
        throw new FleetRefusal("invalid", err instanceof Error ? err.message : String(err))
    }
    if (plan.foreground)
        throw new FleetRefusal("conflict",
            "fleet: the configuration runs the fleet in the foreground (start it in a terminal)")
    return { file, inCode: plan.agents.some((agent) => agent.inCode) }
}
