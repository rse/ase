/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import type { McpServer }     from "@modelcontextprotocol/sdk/server/mcp.js"
import { z }                  from "zod"
import { Command, Option }    from "commander"
import { quote as shQuote }   from "shell-quote"
import semver                 from "semver"

import type Log               from "./ase-lib-log.js"
import {
    Aliases,
    isGetoptTaskPrefix,
    skillHelp,
    splitArgs,
    type AliasTuning,
    type GetoptTaskPrefix
}                             from "./ase-alias-core.js"

/*  tokenize a raw input string into [start,end) token ranges, preserving
    the quoting and escaping so the original text can later be sliced verbatim  */
const tokenizeRanges = (input: string): Array<{ start: number, end: number }> => {
    const ranges: Array<{ start: number, end: number }> = []
    let i = 0
    while (i < input.length) {
        while (i < input.length && /\s/.test(input[i]))
            i++
        if (i >= input.length)
            break
        const start = i
        while (i < input.length && !/\s/.test(input[i])) {
            const ch = input[i]
            if (ch === "\"" || ch === "'") {
                const quote = ch
                i++
                while (i < input.length && input[i] !== quote) {
                    if (quote === "\"" && input[i] === "\\" && i + 1 < input.length)
                        i++
                    i++
                }
                if (i < input.length)
                    i++
            }
            else if (ch === "\\" && i + 1 < input.length)
                i += 2
            else
                i++
        }
        ranges.push({ start, end: i })
    }
    return ranges
}

/*  strip surrounding quotes/escapes from a raw token range so it can be
    compared against an option flag spelling  */
const unquote = (s: string): string => {
    let out = ""
    let j = 0
    while (j < s.length) {
        const ch = s[j]
        if (ch === "\"" || ch === "'") {
            const quote = ch
            j++
            while (j < s.length && s[j] !== quote) {
                if (quote === "\"" && s[j] === "\\" && j + 1 < s.length) {
                    out += s[j + 1]
                    j += 2
                }
                else {
                    out += s[j]
                    j++
                }
            }
            j++
        }
        else if (ch === "\\" && j + 1 < s.length) {
            out += s[j + 1]
            j += 2
        }
        else {
            out += ch
            j++
        }
    }
    return out
}

/*  slice the verbatim trailing arguments from the raw input by skipping all
    leading option tokens (and the separate value tokens they take), mirroring
    the pass-through semantics of commander on the verbatim text  */
const verbatimArgs = (input: string, flagTakesValue: Map<string, boolean>): string => {
    const ranges = tokenizeRanges(input)
    let idx = 0
    while (idx < ranges.length) {
        const tok = unquote(input.slice(ranges[idx].start, ranges[idx].end))
        if (tok === "--") {
            idx++
            break
        }
        if (!tok.startsWith("-") || tok === "-")
            break
        idx++
        if (flagTakesValue.get(tok) === true && idx < ranges.length)
            idx++
    }
    return idx < ranges.length ? input.slice(ranges[idx].start) : ""
}

/*  convert a dashed long option name into its camel-cased commander key  */
const camelKey = (long: string) => long.replace(/-(.)/g, (_, c: string) => c.toUpperCase())

/*  parse the options specification into commander options, plus the
    information needed for list validation, negation resetting, and verbatim
    argument slicing  */
const parseSpec = (spec: string) => {
    const tokens         = spec.split(/\s+/).filter((e) => e.length > 0)
    const re             = /^--([A-Za-z][A-Za-z0-9-]*)(?:\|-([A-Za-z]))?(?:=(\((.*)\)(\.\.\.)?|.*))?$/
    const internals      = new Set<string>()
    const flagTakesValue = new Map<string, boolean>()
    const valueDefaults  = new Map<string, string>()
    const options:  Option[] = []
    const listOpts: Array<{ long: string, choices: string[] }> = []
    const longs:    string[] = []

    /*  implicitly declare the help option, unless the spec declares it already, so
        "--help" and "-h" are accepted even if a caller passes only the skill options  */
    if (!tokens.some((tok) => re.exec(tok)?.[1] === "help"))
        tokens.unshift(tokens.some((tok) => re.exec(tok)?.[2] === "h") ? "--help" : "--help|-h")

    for (const tok of tokens) {
        const m = re.exec(tok)
        if (m === null)
            throw new Error(`invalid spec token "${tok}"`)
        const long       = m[1]
        const short      = m[2] ?? null
        const valuePart  = m[3] ?? null
        const choicePart = m[4] ?? null
        const listMarker = m[5] ?? null
        const takesValue = valuePart !== null
        const choices    = choicePart !== null ? choicePart.split("|") : null
        const isList     = listMarker !== null
        const dflt       = choices !== null ? choices[0] : valuePart
        flagTakesValue.set(`--${long}`, takesValue)
        if (short !== null)
            flagTakesValue.set(`-${short}`, takesValue)
        const head       = short !== null ? `-${short}, --${long}` : `--${long}`
        const flags      = takesValue ? `${head} <value>` : head
        const opt        = new Option(flags)

        /*  keep a spec option named "--no-<x>" a regular option under key "noX", as a
            commander negation of "--<x>" is false both with and without the option  */
        if (long.startsWith("no-"))
            opt.negate = false
        if (takesValue) {
            if (choices !== null && !isList)
                opt.choices(choices)
            opt.default(dflt)
            valueDefaults.set(camelKey(long), dflt ?? "")
        }
        else
            opt.default(false)
        longs.push(long)
        if (choices !== null && isList)
            listOpts.push({ long, choices })
        if (long.startsWith("int-")) {
            /*  internal option: hide from usage help and remember
                its camel-cased key for the info rendering  */
            opt.hideHelp()
            internals.add(camelKey(long))
        }
        options.push(opt)
    }

    /*  add the hidden, implicit negation "--no-<long>" of every option (which commander
        resolves last-one-wins against "--<long>"), except for the help, internal, and
        negating options, and except where the spec declares the negation explicitly  */
    for (const long of longs) {
        const flag = `--no-${long}`
        if (long === "help" || long.startsWith("int-") || long.startsWith("no-") || flagTakesValue.has(flag))
            continue
        flagTakesValue.set(flag, false)
        options.push(new Option(flag).hideHelp())
    }
    return { options, internals, flagTakesValue, valueDefaults, listOpts }
}

/*  expand the option aliases among the leading option tokens (skipping the separate
    value tokens of the options) in place, recursively and cycle-checked  */
const expandAliases = (tokens: string[], aliases: Record<string, string>, flagTakesValue: Map<string, boolean>): string[] => {
    const out: string[] = []
    const expand = (option: string, chain: string[]): void => {
        if (chain.includes(option))
            throw new Error(`cyclic option alias "${[ ...chain, option ].join(" -> ")}"`)
        for (const token of splitArgs(aliases[option])) {
            if (Object.hasOwn(aliases, token))
                expand(token, [ ...chain, option ])
            else
                out.push(token)
        }
    }
    let i = 0
    while (i < tokens.length) {
        const token = tokens[i]
        if (token === "--" || !token.startsWith("-") || token === "-")
            break
        i++
        if (Object.hasOwn(aliases, token))
            expand(token, [])
        else {
            out.push(token)
            if (flagTakesValue.get(token) === true && i < tokens.length)
                out.push(tokens[i++])
        }
    }
    return [ ...out, ...tokens.slice(i) ]
}

/*  the result of parsing the options  */
export type GetoptResult = {
    opts:      Record<string, unknown>
    argv:      string[]
    args:      string
    info:      string
    task?:     string
    taskOnly?: boolean
    help?:     string
}

/*  parse the arguments (a raw string or a token vector) against the options specification,
    after expanding the option aliases in them and in the option defaults of the <tuning>,
    where the option defaults are merged on the level of the parsed options (an explicitly
    given option wins), and a negated value-taking option is reset to its spec default  */
export const getopt = (name: string, spec: string, args: string | string[],
    tuning: AliasTuning = { options: {}, defaults: [] }, taskPrefix?: GetoptTaskPrefix): GetoptResult => {
    const { internals, flagTakesValue, valueDefaults, listOpts } = parseSpec(spec)

    /*  reject option aliases shadowing a real or a negating option  */
    for (const option of Object.keys(tuning.options))
        if (flagTakesValue.has(option))
            throw new Error(`option alias "${option}" shadows an option of "${name}"`)

    /*  parse tokens, after expanding their option aliases, with a fresh commander program  */
    const parse = (tokens: string[]) => {
        let helpText = ""
        const cmd = new Command(name)
            .exitOverride()
            .allowExcessArguments(true)
            .allowUnknownOption(false)
            .passThroughOptions(true)
            .configureOutput({
                writeOut: (str) => { helpText += str },
                writeErr: () => {}
            })
        for (const opt of parseSpec(spec).options)
            cmd.addOption(opt)
        try {
            cmd.parse(expandAliases(tokens, tuning.options, flagTakesValue), { from: "user" })
        }
        catch (err: unknown) {
            /*  intercept commander help/version output  */
            const code = (err as { code?: string } | null)?.code ?? ""
            if (code === "commander.helpDisplayed"
                || code === "commander.help"
                || code === "commander.version")
                throw new Error(`usage information requested\n\n${helpText.trimEnd()}`, { cause: err })

            /*  convert all other commander errors into regular errors, as a caller like
                the CLI terminates silently on a commander error  */
            throw new Error(err instanceof Error ? err.message : String(err), { cause: err })
        }
        return cmd
    }

    /*  parse args  */
    const argsRaw = typeof args === "string" ? args : null
    const argsVec = typeof args === "string" ? splitArgs(args) : args
    const cmd     = parse(argsVec)
    const opts    = { ...cmd.opts() } as Record<string, unknown>

    /*  merge the option defaults, where an explicitly given option wins  */
    if (tuning.defaults.length > 0) {
        let dflt: Command
        try {
            dflt = parse(tuning.defaults)
        }
        catch (err: unknown) {
            throw new Error(`invalid option defaults of "${name}": ${err instanceof Error ? err.message : String(err)}`, { cause: err })
        }
        if (dflt.args.length > 0)
            throw new Error(`invalid option defaults of "${name}": non-option arguments "${shQuote(dflt.args)}"`)
        const values = dflt.opts() as Record<string, unknown>
        for (const key of Object.keys(opts))
            if (cmd.getOptionValueSource(key) !== "cli" && dflt.getOptionValueSource(key) === "cli")
                opts[key] = values[key]
    }

    /*  reset negated value-taking options to their spec defaults  */
    for (const [ key, value ] of valueDefaults)
        if (opts[key] === false)
            opts[key] = value

    /*  validate comma-separated list-of-choices options (only
        the first supplied token is checked here -- skills
        validate the remaining tokens as they consume them)  */
    for (const { long, choices } of listOpts) {
        const v = opts[camelKey(long)]
        if (typeof v !== "string")
            continue
        const items = v.split(",").map((s) => s.trim()).filter((s) => s.length > 0)
        if (items.length > 0 && !choices.includes(items[0]))
            throw new Error(
                `invalid token "${items[0]}" for --${long} ` +
                `(allowed: ${choices.join(", ")})`
            )
    }

    /*  compute verbatim trailing argument string  */
    let argv         = cmd.args
    let argsVerbatim = argsRaw !== null ?
        verbatimArgs(argsRaw, flagTakesValue) :
        shQuote(cmd.args)

    /*  build markdown info rendering of parsed options  */
    const info = Object.entries(opts)
        .filter(([ k ]) => !internals.has(k))
        .map(([ k, v ]) => `${k}: **${shQuote([ String(v) ])}**`)
        .join(", ")

    /*  optionally split off a leading task id from the remaining arguments,
        either as a first token "<id>:" or (on request) as a sole token "<id>",
        where the parsed tokens of the verbatim first token (more than one for an
        inner "#", parsed as a comment) have to agree with it, so an attached
        shell operator (like "<id>:(x)") is never split off  */
    if (taskPrefix !== undefined) {
        let task     = ""
        let taskOnly = false
        const ranges = tokenizeRanges(argsVerbatim)
        const raw    = ranges.length > 0 ? argsVerbatim.slice(ranges[0].start, ranges[0].end) : ""
        const first  = unquote(raw)
        const m      = /^([a-zA-Z0-9#][a-zA-Z0-9#_-]*)(:?)$/.exec(first)
        const count  = m !== null ? splitArgs(raw).length : 0
        const agrees = count > 0 && argv.slice(0, count).join("") === first
        if (m !== null && agrees && m[2] === ":") {
            task         = m[1]
            argv         = argv.slice(count)
            argsVerbatim = ranges.length > 1 ? argsVerbatim.slice(ranges[1].start) : ""
        }
        else if (m !== null && agrees && taskPrefix === "colon-or-bare" && argv.length === count && ranges.length === 1) {
            task         = m[1]
            taskOnly     = true
            argv         = []
            argsVerbatim = ""
        }
        return { opts, argv, args: argsVerbatim, info, task, taskOnly }
    }

    return { opts, argv, args: argsVerbatim, info }
}

/*  the client of an MCP connection, as its handshake names it  */
export type McpClient = { name: string, version: string }

/*  the first Claude Code version calling app-only MCP tools (via "$.mcp.call(..., { asApp: true })"),
    and the metadata hiding such a tool from the model  */
const APP_ONLY_SINCE = "2.1.353"
const APP_ONLY       = { ui: { visibility: [ "app" ] } }

/*  whether an MCP client calls app-only MCP tools  */
const appOnly = (client: McpClient | undefined): boolean =>
    client?.name === "claude-code" && semver.valid(client.version) !== null
        && semver.gte(client.version, APP_ONLY_SINCE)

/*  MCP registration entry point for the option-parser tool  */
export class GetoptMCP {
    constructor (private log: Log, private client?: McpClient) {}

    register (mcp: McpServer): void {
        mcp.registerTool("ase_getopt", {
            title: "ASE option parser",
            _meta: { "anthropic/alwaysLoad": true },
            description:
                "Parse `args` against the options specification in " +
                "`spec` of the form `--<long>[|-<short>][=<default>] ...` " +
                "and return `{ opts, argv, args, info }` as JSON `text`, where " +
                "`argv` is the array of remaining tokens after option parsing, " +
                "`args` is the verbatim substring of the original input " +
                "containing those remaining tokens (quotes preserved), and " +
                "`info` is a markdown rendering of the parsed options in the " +
                "form `key: **value**, key: **value**, ...` for printing at " +
                "the top of a skill. Options whose long name starts with " +
                "`int-` are treated as internal and are excluded from both " +
                "the usage help and the `info` rendering. Every option `--x` " +
                "can be negated by `--no-x`, and the option aliases and option " +
                "defaults configured via `ase alias` for the skill `name` are " +
                "applied, too. With `taskPrefix`, a leading task id is split off " +
                "the remaining arguments and returned as `task` (empty if none): " +
                "a first token `<id>:` (mode `colon`), or additionally a sole " +
                "token `<id>` (mode `colon-or-bare`, then also `taskOnly: true`). " +
                "The option `--help|-h` is always accepted, even if not part of `spec`. " +
                "With the parsed option `help` being `true`, the manual page of the " +
                "skill `name` is additionally returned as `help` (empty if not available).",
            inputSchema: {
                name: z.string()
                    .describe("Name of the caller (e.g. skill name), used in error messages"),
                spec: z.string()
                    .describe("Whitespace-separated option spec, e.g. `--foo|-f --bar --baz|-b=BAZ`"),
                args: z.union([ z.string(), z.array(z.string()) ])
                    .describe("Arguments to parse (string is split shell-like, honoring quotes)"),
                taskPrefix: z.string().optional()
                    .describe("Split off a leading task id `<id>:` (`colon`), or also a sole `<id>` (`colon-or-bare`), " +
                        "where any other value is ignored")
            }
        }, async (args) => {
            try {
                /*  determine the option aliases and option defaults of the caller,
                    where unloadable alias files are ignored with a warning only  */
                let tuning: AliasTuning | undefined
                try {
                    tuning = Aliases.load().tuning(args.name.replace(/^ase:/, ""))
                }
                catch (err: unknown) {
                    this.log.write("warning", `getopt: ignoring aliases: ${err instanceof Error ? err.message : String(err)}`)
                }

                /*  determine the task id splitting mode, where an unknown mode (like an
                    unsubstituted placeholder of a skill) is ignored with a warning only  */
                let taskPrefix: GetoptTaskPrefix | undefined
                if (isGetoptTaskPrefix(args.taskPrefix))
                    taskPrefix = args.taskPrefix
                else if (args.taskPrefix !== undefined && args.taskPrefix !== "")
                    this.log.write("warning", `getopt: ignoring unknown task prefix mode "${args.taskPrefix}"`)

                /*  parse args with the option aliases and option defaults of the caller  */
                const result = getopt(args.name, args.spec, args.args, tuning, taskPrefix)

                /*  serve the manual page of the skill on request, so the
                    agent never has to read (or invent) it on its own  */
                if (result.opts.help === true)
                    result.help = skillHelp(args.name.replace(/^ase:/, ""))
                return {
                    content: [ { type: "text", text: JSON.stringify(result) } ]
                }
            }
            catch (err: unknown) {
                const message = err instanceof Error ? err.message : String(err)
                return {
                    isError: true,
                    content: [ { type: "text", text: `ERROR: ${message}` } ]
                }
            }
        })
        /*  tool of the ASE mod, app-only (hidden from the model) only for a client calling
            such tools (as an older Claude Code could not call it at all), where the client
            is known from the "ase mcp" bridge resp. from the MCP handshake  */
        const tuning = mcp.registerTool("ase_alias_tuning", {
            title: "ASE option aliases",
            ...(appOnly(this.client) ? { _meta: APP_ONLY } : {}),
            description:
                "Return the effective option aliases and option defaults, configured via " +
                "`ase alias` in the alias files of the user and the project, of the skill " +
                "`name` as `{ options, defaults }`, where `options` maps each " +
                "option alias `--<name>` to its expansion and `defaults` is the array of " +
                "the option default tokens.",
            inputSchema: {
                name: z.string()
                    .describe("Name of the skill (e.g. `ase-code-lint`, optionally prefixed with `ase:`)")
            },
            outputSchema: {
                options:  z.record(z.string(), z.string()).describe("option aliases and their expansions"),
                defaults: z.array(z.string()).describe("option default tokens")
            }
        }, async (args) => {
            try {
                const tuning: AliasTuning = Aliases.load().tuning(args.name.replace(/^ase:/, ""))
                return {
                    structuredContent: tuning,
                    content:           [ { type: "text", text: JSON.stringify(tuning) } ]
                }
            }
            catch (err: unknown) {
                const message = err instanceof Error ? err.message : String(err)
                return {
                    isError: true,
                    content: [ { type: "text", text: `ERROR: ${message}` } ]
                }
            }
        })

        /*  follow the client of a handshake answered by this server itself (as the
            "ase mcp" bridge does in-process), without announcing a tool list change  */
        const initialized = mcp.server.oninitialized
        mcp.server.oninitialized = () => {
            initialized?.()
            const client = mcp.server.getClientVersion()
            if (client !== undefined)
                tuning._meta = appOnly(client) ? APP_ONLY : undefined
        }
    }
}

