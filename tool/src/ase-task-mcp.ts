/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import { z }                                              from "zod"
import type { McpServer }                                 from "@modelcontextprotocol/sdk/server/mcp.js"

import type Log                                           from "./ase-lib-log.js"
import { Markdown }                                       from "./ase-service-markdown.js"
import * as Core                                          from "./ase-task-store-core.js"
import { requestsOf }                                     from "./ase-task-request.js"
import { fileList, fileRead, fileWrite, fileDelete, fileNameOf } from "./ase-task-file.js"
import type { UsageTracker }                              from "./ase-service-otel.js"
import { Task, usageText }                                from "./ase-task.js"
import type { TaskSaved }                                 from "./ase-task.js"

/*  render a caught error as an MCP tool error result  */
const mcpError = (err: unknown) => {
    const message = err instanceof Error ? err.message : String(err)
    return {
        isError: true,
        content: [ { type: "text" as const, text: `ERROR: ${message}` } ]
    }
}

/*  render a text as an MCP tool result  */
const mcpText = (text: string) =>
    ({ content: [ { type: "text" as const, text } ] })

/*  the texts of an SVG document: the content of its "text" elements (without nested markup,
    with entities decoded, and whitespace collapsed), one per line, in document order  */
const SVG_ENTITIES: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: "\"", apos: "'" }
const svgTexts = (svg: string): string[] => {
    const entity = (_all: string, hex?: string, dec?: string, name?: string): string => {
        const code = hex !== undefined ? parseInt(hex, 16) : dec !== undefined ? parseInt(dec, 10) : undefined
        if (code !== undefined)
            return code <= 0x10FFFF ? String.fromCodePoint(code) : "\uFFFD"
        return SVG_ENTITIES[name!.toLowerCase()]!
    }
    return [ ...svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g) ]
        .map((m) => m[1]!.replace(/<[^>]*>/g, "")
            .replace(/&(?:#x([0-9a-f]+)|#(\d+)|(lt|gt|amp|quot|apos));/gi, entity)
            .replace(/\s+/g, " ").trim())
        .filter((text) => text !== "")
}

/*  render a task id scheme warning as a trailing notice line of an MCP tool result
    (not as "WARNING:", as callers treat such a result as a failed operation)  */
const notice = (warning: string): string =>
    warning !== "" ? `\nNOTICE: ${warning}` : ""

/*  render the frontmatter keys of a task plan text as a trailing delimited block of an MCP
    tool result, so a caller can take over keys changed by the task store without a re-load  */
const headOf = (text: string): string => {
    const m = text.match(/^---\n([\s\S]*?)\n---(?:\n|$)/)
    return `\n<task-plan-head>\n${m !== null ? m[1] : ""}\n</task-plan-head>\n`
}

/*  MCP registration entry point for task tools (with the task assignment
    handling the AI usage windows through the usage tracker of the service)  */
export class TaskMCP {
    constructor (private log: Log, private usage?: UsageTracker) {}

    /*  register MCP tools  */
    register (mcp: McpServer): void {
        /*  task list  */
        mcp.registerTool("ase_task_list", {
            title: "ASE task list",
            description:
                "List all persisted tasks. " +
                "Returns a `tasks` array (in natural `id` order, numbers by their value) where each item has the " +
                "task `id`, the `status` of its plan (the `Status:` frontmatter key, defaulting " +
                "to the initial state of the configured task lifecycle model), and the `title` of " +
                "its plan (the `#   TASK: <title>` heading, empty if absent). " +
                "If `verbose` is `true`, each item additionally has an `mtime` field " +
                "(last modification time of the task plan, formatted as `YYYY-MM-DD HH:MM`) " +
                "and an `effort` field (the T-shirt size of its valid `Effort:` frontmatter key, " +
                "empty if not estimated). " +
                "Returns an empty array if no tasks exist.",
            inputSchema:  {
                verbose: z.boolean().optional()
                    .describe("if true, also include the `mtime` and `effort` fields per task (default: false)")
            },
            outputSchema: {
                tasks: z.array(z.object({
                    id:     z.string().describe("task identifier"),
                    status: z.string().describe("task plan lifecycle status (`Status:` frontmatter key, " +
                        "defaulting to the initial state of the configured task lifecycle model)"),
                    title:  z.string().describe("task plan title (`#   TASK: <title>` heading, empty if absent)"),
                    mtime:  z.string().optional()
                        .describe("task plan modification time (`YYYY-MM-DD HH:MM`); only present if `verbose` is true"),
                    effort: z.string().optional()
                        .describe("task effort size (`XS`, `S`, `M`, `L`, or `XL`, empty if not estimated); " +
                            "only present if `verbose` is true")
                })).describe("all persisted tasks in natural id order")
            }
        }, async (args) => {
            try {
                const verbose = args.verbose ?? false
                const items   = await Task.list(this.log)
                const tasks   = verbose ? items :
                    items.map(({ id, status, title }) => ({ id, status, title }))
                const result  = { tasks }
                return {
                    structuredContent: result,
                    content:           [ { type: "text", text: JSON.stringify(result) } ]
                }
            }
            catch (err: unknown) {
                return mcpError(err)
            }
        })

        /*  register the further MCP tools  */
        this.registerLoadTool(mcp)
        this.registerSaveTool(mcp)
        this.registerEditTool(mcp)
        this.registerPlanTools(mcp)
        this.registerFileTool(mcp)
        this.registerStatusTools(mcp)
        this.registerAssignTool(mcp)
        this.registerIdTools(mcp)
    }

    /*  register the MCP tool loading a task plan  */
    private registerLoadTool (mcp: McpServer): void {
        /*  task load  */
        mcp.registerTool("ase_task_load", {
            title: "ASE task load",
            _meta: { "anthropic/alwaysLoad": true },
            description:
                "Load a previously persisted task by `id`. " +
                "Returns the task as `text`, normalized into the current Markdown frontmatter shape; " +
                "returns a `WARNING: no task plan \"<id>\" exists yet (a new task)` line instead " +
                "(without any delimiter or tag lines) if no task exists for the `id`. " +
                "The `variant` argument selects the returned form of the plan: " +
                "`source` (the default) is the *authoring* form and the *only* form which may be " +
                "edited and passed back into `ase_task_save`; " +
                "`render` is the *rendering-prepared* form, which is for *display only* and " +
                "MUST NOT be persisted; " +
                "`both` returns the source form enclosed in `<task-plan-source>` delimiter lines, " +
                "followed by the render form enclosed in `<task-plan-render>` delimiter lines. " +
                "If `tag` is `true`, the entity tag of the loaded plan is additionally returned in a trailing " +
                "`<task-plan-tag>` delimiter line, to be passed as `base` into `ase_task_save` for a conditional save. " +
                "The `attachments` argument selects the returned form of the attachment payloads: `elided` (the default) " +
                "replaces the non-empty `Data` of each attachment block with a `[elided: <n> lines]` marker " +
                "(keeping all other keys), which `ase_task_save` restores from the stored plan as long as the " +
                "block is kept (removing the block removes the attachment, replacing the marker replaces the " +
                "payload); `full` returns the complete payloads, needed only to process them as a whole " +
                "(a single payload is better fetched via `ase_task_attachment`).",
            inputSchema: {
                id: z.string()
                    .describe("task identifier (allowed characters: A-Z, a-z, 0-9, '#', '_', '-')"),
                variant: z.enum([ "source", "render", "both" ]).optional()
                    .describe("returned form of the plan: `source` (authoring form, the default), " +
                        "`render` (rendering-prepared form, display only), or `both` " +
                        "(both forms, each enclosed in its delimiter lines)"),
                attachments: z.enum([ "elided", "full" ]).optional()
                    .describe("returned form of the attachment payloads: `elided` (each replaced " +
                        "by a marker restored on saving, the default) or `full` (complete)"),
                tag: z.boolean().optional()
                    .describe("if true, additionally return the entity tag of the plan in a trailing " +
                        "`<task-plan-tag>` delimiter line (default: false)")
            }
        }, async (args) => {
            try {
                const loaded = await Task.source(this.log, args.id, args.attachments !== "full")

                /*  explicitly report a missing task, as an empty result looks like a tool failure  */
                if (loaded === null)
                    return mcpText(`WARNING: no task plan "${args.id}" exists yet (a new task)`)
                const source  = loaded.text
                const variant = args.variant ?? "source"
                let text = source
                if (variant === "render")
                    text = Markdown.prepare(source)
                else if (variant === "both")
                    text =
                        `<task-plan-source>\n${source}\n</task-plan-source>\n\n` +
                        `<task-plan-render>\n${Markdown.prepare(source)}\n</task-plan-render>\n`
                if (args.tag === true)
                    text += `\n<task-plan-tag>${loaded.tag}</task-plan-tag>\n`
                return mcpText(text)
            }
            catch (err: unknown) {
                return mcpError(err)
            }
        })
    }

    /*  register the MCP tool saving a task plan  */
    private registerSaveTool (mcp: McpServer): void {
        /*  task save  */
        mcp.registerTool("ase_task_save", {
            title: "ASE task save",
            _meta: { "anthropic/alwaysLoad": true },
            description:
                "Persist a task as `text` under `id` (to change single places of an existing task, " +
                "prefer `ase_task_edit`). " +
                "The `text` MUST be the *authoring* form of the plan (as returned by the " +
                "`source` variant of `ase_task_load`) and hence MUST NOT carry any rendering " +
                "artifacts. Overwrites an existing task for the same `id` only with `base` (conditionally, " +
                "see below) or with `force` (unconditionally, for a deliberate overwrite only), and otherwise " +
                "fails if a task with this `id` already exists (as it does with `create` being `true`, to be used " +
                "on the first save of a task whose `id` was allocated via `ase_task_newid`), where the error of a save " +
                "without `create` carries the current entity tag of the stored plan, to be passed as `base`. " +
                "Returns a status `text` by default, or, if `render` is `true`, the " +
                "*rendering-prepared* form of the just-saved plan (with its attachment payloads elided), " +
                "for display purposes only, and, if `head` is `true` (and `render` is not), additionally " +
                "the frontmatter keys of the just-saved plan in `<task-plan-head>` delimiter lines. " +
                "An attachment block whose `Data` is an `[elided: <n> lines]` marker (see `ase_task_load`) gets " +
                "its payload restored from the stored attachment of the same `Type` (preferably also of the same " +
                "`Created`); the save fails if there is no such stored attachment. " +
                "The `Status:` frontmatter key of `text` is checked against the configured task " +
                "lifecycle model: if a changed status is not a state of the model or not reachable " +
                "from the previously saved status via one or more transitions of the state machine, " +
                "the save fails with an error. Prefer the `ase_task_status` MCP tool for pure status changes. " +
                "If `id` does not conform to the task id scheme of the project, the returned `text` " +
                "additionally carries a trailing `NOTICE: <info>` line. " +
                "With `base` (the entity tag of the plan the `text` is based on, as returned by `ase_task_load` " +
                "with `tag` or by a previous `ase_task_save` with `tag` or `base`), the save is conditional: if the " +
                "plan was changed meanwhile (by anybody else), the change of `text` is merged part-wise (per frontmatter " +
                "key, per `##` body section, and per attachment) into the changed plan, reported by a trailing " +
                "`NOTICE:` line, and the save fails with an error only if both changed the same part. " +
                "If `tag` is `true` or `base` is given, the returned `text` additionally carries the entity tag " +
                "of the just-saved plan (after a merge, the one of `text`, so a next save is merged again) in a " +
                "trailing `<task-plan-tag>` delimiter line, to be passed as `base` into the next `ase_task_save` of this plan.",
            inputSchema: {
                id: z.string()
                    .describe("task identifier (allowed characters: A-Z, a-z, 0-9, '#', '_', '-')"),
                text: z.string()
                    .describe("text content of the task, in its authoring form"),
                create: z.boolean().optional()
                    .describe("if true, fail if a task with `id` already exists instead of overwriting it (default: false)"),
                render: z.boolean().optional()
                    .describe("if true, return the rendering-prepared form of the just-saved " +
                        "plan instead of a status message (default: false)"),
                head: z.boolean().optional()
                    .describe("if true and without `render`, additionally return the frontmatter keys " +
                        "of the just-saved plan in `<task-plan-head>` delimiter lines (default: false)"),
                base: z.string().optional()
                    .describe("entity tag of the plan the text is based on, for a conditional save, " +
                        "merging a change made meanwhile (default: no overwrite of an existing task, unless `force`)"),
                force: z.boolean().optional()
                    .describe("if true and without `base`, unconditionally overwrite an existing task, " +
                        "discarding any change made meanwhile (default: false)"),
                tag: z.boolean().optional()
                    .describe("if true, additionally return the entity tag of the just-saved plan in a trailing " +
                        "`<task-plan-tag>` delimiter line (default: false, but implied by `base`)")
            }
        }, async (args) => {
            try {
                /*  without "base" and "force", never overwrite an existing task (i.e., save create-only)  */
                const base     = args.base !== undefined && args.base !== "" ? args.base : undefined
                const implicit = base === undefined && args.create !== true && args.force !== true
                let result: TaskSaved
                try {
                    result = await Task.save(this.log, args.id, args.text, base, args.create === true || implicit)
                }
                catch (err: unknown) {
                    if (base !== undefined && err instanceof Core.Problem && err.status === 412)
                        throw new Error(`task: task "${args.id}" was changed meanwhile and cannot be merged -- ` +
                            `save refused (reload the task and apply the change again): ${err.message}`, { cause: err })
                    if (implicit && err instanceof Error && err.cause instanceof Core.Problem && err.cause.status === 412) {
                        /*  report the current entity tag, so a single follow-up save succeeds without a re-load  */
                        const stored = await Task.source(this.log, args.id).catch(() => null)
                        if (stored === null)
                            throw new Error(`task: task "${args.id}" already exists -- save refused ` +
                                "(pass its entity tag as `base` for a conditional save, or `force` for an overwrite)", { cause: err })
                        throw new Error(`task: task "${args.id}" already exists -- save refused -- ` +
                            `current entity tag: ${stored.tag} (pass it as \`base\` for a conditional save ` +
                            "of your text over the stored plan, or `force` for an overwrite)", { cause: err })
                    }
                    throw err
                }

                /*  return the rendering-prepared content on demand, so a caller
                    displaying the just-saved plan does not have to re-load it
                    (rendered from the stored plan, as the store normalizes the text,
                    but only if it still is the just-saved one, i.e., carries its
                    entity tag, else from the plan as sent), and the entity tag of the
                    just-saved plan for a conditional save (as reported by the save
                    itself, so it never is the one of a subsequent save of somebody else)  */
                const render = args.render ?? false
                const head   = !render && (args.head ?? false)
                const stored = render || head ? await Task.source(this.log, args.id, true) : null
                const source = stored !== null && (stored.tag === result.tag || result.merged) ? stored.text : result.text
                const text   = (render ? Markdown.prepare(source) : `OK: saved task "${args.id}"`) +
                    (head ? headOf(source) : "") +
                    notice(result.warning) +
                    notice(result.merged ? `task "${args.id}" was changed meanwhile and the change was merged ` +
                        "into it -- load it again before showing or further changing its content" : "") +
                    (base !== undefined || args.tag === true ? `\n<task-plan-tag>${result.tag}</task-plan-tag>\n` : "")
                return mcpText(text)
            }
            catch (err: unknown) {
                return mcpError(err)
            }
        })
    }

    /*  register the MCP tool editing a task plan  */
    private registerEditTool (mcp: McpServer): void {
        /*  task edit  */
        mcp.registerTool("ase_task_edit", {
            title: "ASE task edit",
            _meta: { "anthropic/alwaysLoad": true },
            description:
                "Change single places of the persisted task `id` by replacing literal texts, without passing the " +
                "complete plan: use it to change an existing task, and `ase_task_save` for a new task or to " +
                "replace most of its body. Each of the `edits` replaces its `old` text by its `new` text (empty to " +
                "delete it), in the given order and each on the result of the preceding ones, where `old` has to " +
                "occur exactly once in the frontmatter and body (as returned by `ase_task_load`, never in an " +
                "attachment), else nothing is saved. Each of the `attach` entries replaces the last attachment of " +
                "exactly this `type` (keeping its `Created`, `Desc` unless given, and other keys) or is appended, " +
                "but never the usage attachment, a file (see `ase_task_file`), or an elision marker as `data`. At least one of `edits` and " +
                "`attach` is required. The plan is saved through the task store, which checks its " +
                "`Status:` key against the task lifecycle model, and `Modified:` is refreshed if the body changed. " +
                "With `base` (the entity tag of the plan the `edits` are based on, as returned by `ase_task_load` or " +
                "`ase_task_save` with `tag`), the edit is refused if the plan was changed meanwhile (by anybody else). " +
                "Returns a status `text` by default, or, if `render` is `true`, the *rendering-prepared* form of " +
                "the edited plan (with its attachment payloads elided), for display purposes only, and, if `head` " +
                "is `true` (and `render` is not), additionally the frontmatter keys of the edited plan in " +
                "`<task-plan-head>` delimiter lines. If `tag` is `true` or `base` is given, the returned `text` " +
                "additionally carries the entity tag of the saved plan in a trailing `<task-plan-tag>` delimiter line.",
            inputSchema: {
                id: z.string()
                    .describe("task identifier (allowed characters: A-Z, a-z, 0-9, '#', '_', '-')"),
                edits: z.array(z.object({
                    old: z.string().describe("literal text to replace (not empty, occurring exactly once)"),
                    new: z.string().describe("literal replacement text (empty to delete)")
                })).optional()
                    .describe("replacements in the frontmatter and body, applied in order"),
                attach: z.array(z.object({
                    type: z.string().describe("exact value of the `Type` key of the attachment"),
                    desc: z.string().optional().describe("value of its `Desc` key (default: the replaced one)"),
                    data: z.string().describe("payload of the attachment")
                })).optional()
                    .describe("attachments to replace (the last one of the `type`) or to append"),
                base: z.string().optional()
                    .describe("entity tag of the plan the edits are based on, refusing the edit if the plan " +
                        "was changed meanwhile (default: no such check)"),
                render: z.boolean().optional()
                    .describe("if true, return the rendering-prepared form of the edited plan instead " +
                        "of a status message (default: false)"),
                head: z.boolean().optional()
                    .describe("if true and without `render`, additionally return the frontmatter keys " +
                        "of the edited plan in `<task-plan-head>` delimiter lines (default: false)"),
                tag: z.boolean().optional()
                    .describe("if true, additionally return the entity tag of the saved plan in a trailing " +
                        "`<task-plan-tag>` delimiter line (default: false, but implied by `base`)")
            }
        }, async (args) => {
            try {
                const base   = args.base !== undefined && args.base !== "" ? args.base : undefined
                const result = await Task.edit(this.log, args.id, args.edits ?? [], args.attach ?? [], base)
                const render = args.render ?? false
                const head   = !render && (args.head ?? false)
                return mcpText((render ? Markdown.prepare(result.text) : `OK: edited task "${args.id}"`) +
                    (head ? headOf(result.text) : "") +
                    (base !== undefined || args.tag === true ? `\n<task-plan-tag>${result.tag}</task-plan-tag>\n` : ""))
            }
            catch (err: unknown) {
                return mcpError(err)
            }
        })
    }

    /*  register the MCP tools reading an attachment of, deleting, and renaming a task plan  */
    private registerPlanTools (mcp: McpServer): void {
        /*  task attachment  */
        mcp.registerTool("ase_task_attachment", {
            title: "ASE task attachment",
            description:
                "Get the complete payload (`Data`) of an attachment of the persisted task `id` by its exact `type` " +
                "(the value of its `Type` key, like `text/x-diff; charset=utf-8; kind=\"draft\"`), " +
                "e.g. to process a payload elided by `ase_task_load`. If several attachments carry this `Type`, " +
                "the last one is taken. Returns the payload verbatim as `text`, except for an image type " +
                "(`image/*`, like the sketch pages), whose payload is returned rasterized as PNG image content " +
                "(preceded by the verbatim texts of an SVG), unless `raw` is true, " +
                "or a `WARNING:` if no such attachment with an embedded payload exists, resp. if it is a file " +
                "(of kind `file`, whose content is got via `ase_task_file`).",
            inputSchema: {
                id: z.string()
                    .describe("task identifier (allowed characters: A-Z, a-z, 0-9, '#', '_', '-')"),
                type: z.string()
                    .describe("exact value of the `Type` key of the attachment"),
                raw: z.boolean().default(false)
                    .describe("return the payload of an image type verbatim instead of rasterized (default: false)")
            }
        }, async (args) => {
            try {
                if (fileNameOf(args.type) !== null)
                    return mcpText(`WARNING: attachment of type "${args.type}" is a file of task "${args.id}" ` +
                        `-- get its content via \`ase_task_file\` (op \`get\`, name "${fileNameOf(args.type)}")`)
                const attachment = (await Task.attachments(this.log, args.id)).findLast((a) => a.type === args.type)
                if (attachment?.data === undefined)
                    return mcpText(`WARNING: no attachment of type "${args.type}" with an embedded payload in task "${args.id}"`)
                if (args.raw || !/^image\//i.test(args.type.trim()))
                    return mcpText(attachment.data)

                /*  rasterize an image (on a white background, as sketches and diagrams assume
                    one, and bounded in size), so it can be seen instead of read as markup, where the
                    texts of an SVG are given verbatim, too (so none is misread), and fall back to
                    the verbatim payload if it cannot be rasterized  */
                const { Rasterize } = await import("./ase-util-rasterize.js")
                try {
                    const input = Rasterize.decode(attachment.data)
                    const image = await Rasterize.renderIsolated(input.svg, {
                        scale: 1, width: 0, height: 0, density: 1, background: "#ffffff",
                        font: [], smart: false, maximum: 1600
                    })
                    const texts = input.info !== null ? [] : svgTexts(input.svg)
                    const head  = `[Image: ${args.type}, ${image.width}x${image.height}]` +
                        (texts.length > 0 ? `\n[Texts:]\n${texts.join("\n")}` : "")
                    return {
                        content: [
                            { type: "text" as const, text: head },
                            { type: "image" as const, data: Buffer.from(image.png).toString("base64"), mimeType: "image/png" }
                        ]
                    }
                }
                catch (err: unknown) {
                    const reason = err instanceof Error ? err.message : String(err)
                    return mcpText(`[Image: ${args.type}, not rasterizable: ${reason}]\n${attachment.data}`)
                }
            }
            catch (err: unknown) {
                return mcpError(err)
            }
        })

        /*  task delete  */
        mcp.registerTool("ase_task_delete", {
            title: "ASE task delete",
            description:
                "Delete a previously persisted task by `id`. " +
                "Returns a status `text` indicating whether a task existed and was removed.",
            inputSchema: {
                id: z.string()
                    .describe("task identifier (allowed characters: A-Z, a-z, 0-9, '#', '_', '-')")
            }
        }, async (args) => {
            try {
                const removed = await Task.delete(this.log, args.id)
                const msg     = removed ?
                    `OK: removed task "${args.id}"` :
                    `WARNING: no task "${args.id}" to remove`
                return mcpText(msg)
            }
            catch (err: unknown) {
                return mcpError(err)
            }
        })

        /*  task rename  */
        mcp.registerTool("ase_task_rename", {
            title: "ASE task rename",
            description:
                "Rename a previously persisted task from `old` to `new`, " +
                "rewriting its embedded `Id:` frontmatter key, the `After:` references of all " +
                "other tasks, and, for an explicit epic (`Group:` equals `Id:`), the `Group:` " +
                "references of itself and its member tasks. " +
                "Returns a status `text` indicating whether the rename succeeded. " +
                "Fails with an error if the target id already exists.",
            inputSchema: {
                old: z.string()
                    .describe("old task identifier (allowed characters: A-Z, a-z, 0-9, '#', '_', '-')"),
                new: z.string()
                    .describe("new task identifier (allowed characters: A-Z, a-z, 0-9, '#', '_', '-')")
            }
        }, async (args) => {
            try {
                const result = await Task.rename(this.log, args.old, args.new)
                const msg    = result !== null ?
                    `OK: renamed task "${args.old}" to "${args.new}" ` +
                    `(updated references in ${result.references} other task(s))` + notice(result.warning) :
                    `WARNING: no task "${args.old}" to rename`
                return mcpText(msg)
            }
            catch (err: unknown) {
                return mcpError(err)
            }
        })
    }

    /*  register the MCP tool listing, adding, getting, replacing, and deleting the files of a task  */
    private registerFileTool (mcp: McpServer): void {
        /*  task file  */
        mcp.registerTool("ase_task_file", {
            title: "ASE task file",
            description:
                "Manage the files attached to the persisted task `id` (attachments of kind `file`, each identified by " +
                "its `name`), by the operation `op`: `list` returns a JSON array of the files, each with its `name`, " +
                "`size` (bytes), MIME `type`, `desc`, `created`, and `modified`; `add` adds the file `name` with the " +
                "content `data` (failing if it exists); `get` returns the content of the file `name` (UTF-8 text as " +
                "text, a binary image as image content, and other binary content as an embedded resource blob); " +
                "`replace` replaces the content of the file `name` (failing if it does not exist, keeping its `desc` " +
                "and MIME `type` unless given); `delete` deletes the file `name`. The `data` is UTF-8 text, or with " +
                "`encoding` `base64` binary content. A file has at most 4 MiB, all files of a task together at " +
                "most 8 MiB stored. For local files prefer the CLI `ase task file`, which reads and writes them directly. " +
                "Returns a status `text`, or an `ERROR:` if the task or file does not exist or the file is refused.",
            inputSchema: {
                id: z.string()
                    .describe("task identifier (allowed characters: A-Z, a-z, 0-9, '#', '_', '-')"),
                op: z.enum([ "list", "add", "get", "replace", "delete" ])
                    .describe("operation on the files of the task"),
                name: z.string().optional()
                    .describe("file name (letters, digits, '.', '_', and '-', at most 100 characters, " +
                        "not starting with '.' or '-'); required for all operations except `list`"),
                data: z.string().optional()
                    .describe("content of the file for `add` and `replace`"),
                encoding: z.enum([ "utf8", "base64" ]).optional()
                    .describe("encoding of `data`: `utf8` (text, the default) or `base64` (binary content)"),
                type: z.string().optional()
                    .describe("MIME type of the file for `add` and `replace` (default: `text/plain; charset=utf-8` " +
                        "for text, else `application/octet-stream`)"),
                desc: z.string().optional()
                    .describe("single-line description of the file for `add` and `replace` (empty removes it)")
            }
        }, async (args) => {
            try {
                if (args.op === "list") {
                    const files = await fileList(this.log, args.id)
                    if (files === null)
                        throw new Error(`file: no task "${args.id}"`)
                    return mcpText(JSON.stringify(files))
                }
                const name = args.name ?? ""
                if (name === "")
                    throw new Error(`file: operation "${args.op}" requires a file \`name\``)
                if (args.op === "get") {
                    const found = await fileRead(this.log, args.id, name)
                    if (found === null)
                        throw new Error(`file: no file "${name}" in task "${args.id}"`)
                    let text: string | null = null
                    try {
                        text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(found.content)
                    }
                    catch (_err: unknown) {
                        /*  binary content  */
                    }
                    if (text !== null && !text.includes("\0"))
                        return mcpText(text)
                    const blob = found.content.toString("base64")
                    if (/^image\//i.test(found.type))
                        return { content: [ { type: "image" as const, data: blob, mimeType: found.type.split(";")[0]!.trim() } ] }
                    const uri = `ase-task-file:${encodeURIComponent(args.id)}/${name}`
                    return { content: [ { type: "resource" as const, resource: { uri, mimeType: found.type, blob } } ] }
                }
                if (args.op === "delete") {
                    if (!await fileDelete(this.log, args.id, name))
                        throw new Error(`file: no file "${name}" in task "${args.id}"`)
                    return mcpText(`OK: deleted file "${name}" of task "${args.id}"`)
                }
                if (args.data === undefined)
                    throw new Error(`file: operation "${args.op}" requires the file content \`data\``)
                if (args.encoding === "base64" && !/^[A-Za-z0-9+/\s]*={0,2}\s*$/.test(args.data))
                    throw new Error("file: `data` is no valid base64")
                const content = Buffer.from(args.data, args.encoding === "base64" ? "base64" : "utf8")
                const mode    = args.op === "add" ? "create" : "replace"
                await fileWrite(this.log, args.id, name, content, { type: args.type, desc: args.desc, mode })
                return mcpText(`OK: ${args.op === "add" ? "added" : "replaced"} file "${name}" ` +
                    `of task "${args.id}" (${content.length} bytes)`)
            }
            catch (err: unknown) {
                return mcpError(err)
            }
        })
    }

    /*  register the MCP tools getting/setting the status of and requesting the processing of a task plan  */
    private registerStatusTools (mcp: McpServer): void {
        /*  task status get/set  */
        mcp.registerTool("ase_task_status", {
            title: "ASE task status get/set",
            description:
                "Get or set the lifecycle `status` of the task plan `id` (its `Status:` frontmatter key). " +
                "If `status` is provided, it is set (case-insensitively, validated against the states of " +
                "the configured task lifecycle model, leaving the `Modified:` key alone) and a status `text` " +
                "is returned. Otherwise the current status is returned " +
                "as `text`, defaulting to the initial state of the model. " +
                "Fails with an error if no task exists, the status is unknown, or the status is not " +
                "reachable from the current one via one or more transitions of the state machine of the model.",
            inputSchema: {
                id: z.string()
                    .describe("task identifier (allowed characters: A-Z, a-z, 0-9, '#', '_', '-')"),
                status: z.string().optional()
                    .describe("lifecycle status to set (a state of the configured task lifecycle model, " +
                        "case-insensitive); if omitted, the current status is returned")
            }
        }, async (args) => {
            try {
                if (args.status !== undefined) {
                    const result = await Task.setStatus(this.log, args.id, args.status)
                    const text   = `OK: set status of task "${args.id}" from "${result.from}" to "${result.to}"`
                    return mcpText(text)
                }
                const text = await Task.getStatus(this.log, args.id)
                return mcpText(text)
            }
            catch (err: unknown) {
                return mcpError(err)
            }
        })

        /*  task request  */
        mcp.registerTool("ase_task_request", {
            title: "ASE task request",
            description:
                "Request the processing of the persisted task `id` by a `prompt`, attached as a request of the " +
                "`name` (`edit` for the edit requests of the `ase agent editor`, any other name for the requests " +
                "of a request agent of a definition), replacing its failed requests of the name. " +
                "Returns a status `text`. Fails with an error if the task does not exist or is finished, " +
                "while a request of the name is being processed, or if the `prompt` of an `edit` request is empty.",
            inputSchema: {
                id: z.string()
                    .describe("task identifier (allowed characters: A-Z, a-z, 0-9, '#', '_', '-')"),
                name: z.string()
                    .describe("request name (a lower-case word of letters, digits, and dashes)"),
                prompt: z.string().optional()
                    .describe("prompt of the request (may be empty for any other name than `edit`, " +
                        "for the request agents ignoring the prompts of their requests)")
            }
        }, async (args) => {
            try {
                await requestsOf(args.name).request(this.log, args.id, args.prompt ?? "")
                return mcpText(`OK: requested "${args.name}" of task "${args.id}"`)
            }
            catch (err: unknown) {
                return mcpError(err)
            }
        })
    }

    /*  register the MCP tool assigning a task plan (with AI usage accounting)  */
    private registerAssignTool (mcp: McpServer): void {
        /*  task assignment (with AI usage accounting)  */
        mcp.registerTool("ase_task_assign", {
            title: "ASE task assignment",
            description:
                "Assign the task plan `id` to `assignee` (its `Assignee:` frontmatter key, leaving the " +
                "`Modified:` key alone) on behalf of the agent tool `session`. The assignee `me` (or the " +
                "current user id) assigns it to oneself and opens (or attaches the session to) the AI usage " +
                "window of the task, which accounts the AI request time, tokens, and costs of all turns of the " +
                "session (received via OpenTelemetry), plus the human time and costs. Any other assignee, or " +
                "`none` (removing the `Assignee:` key), gives the task back: it closes the usage window and, " +
                "after a grace period of 10 seconds for late telemetry, atomically adds the accumulated usage " +
                "to the `time.{ai,hr,real}` (minutes), `token.{cread,cwrite,input,output}`, and `cost.{ai,hr}` " +
                "(USD) amounts of the usage attachment (`Type: application/yaml; kind=\"usage\"`) of the task. " +
                "Returns a status `text` with the previous and new assignee, the window action " +
                "(`opened`, `attached`, `closed`, or `none`), and the booked usage, plus a trailing " +
                "`NOTICE: <info>` line if telemetry seems not to be activated.",
            inputSchema: {
                id: z.string()
                    .describe("task identifier (allowed characters: A-Z, a-z, 0-9, '#', '_', '-')"),
                assignee: z.string()
                    .describe("assignee: `me` (oneself), `none` (unassign), or any other name"),
                session: z.string()
                    .describe("session identifier of the agent tool (allowed characters: A-Z, a-z, 0-9, '_', '-')"),
                tool: z.enum([ "claude", "codex", "copilot" ]).optional()
                    .describe("agent tool of the session, for checking its telemetry activation (default: none)")
            }
        }, async (args) => {
            try {
                if (this.usage === undefined)
                    throw new Error("task: assignment requires the usage tracker of the ASE service")
                const result = await this.usage.assign(args.id, args.assignee, args.session)
                let warning  = result.notice
                if (warning === "" && args.tool !== undefined && (result.action === "opened" || result.action === "attached")) {
                    const { SetupSettings } = await import("./ase-setup-settings.js")
                    if (!await new SetupSettings(this.log).telemetryActive(args.tool))
                        warning = `telemetry is not activated for tool "${args.tool}" ` +
                            `(run "ase setup telemetry activate --tool ${args.tool}"), so no usage is accounted`
                }
                const text = `OK: assigned task "${args.id}" from "${result.from || "(nobody)"}" ` +
                    `to "${result.to || "(nobody)"}", usage window: ${result.action}` +
                    (result.action === "closed" ? `, booked: ${usageText(result.booked)}` : "") +
                    notice(warning)
                return mcpText(text)
            }
            catch (err: unknown) {
                return mcpError(err)
            }
        })
    }

    /*  register the MCP tools generating task ids and getting/setting the active task id  */
    private registerIdTools (mcp: McpServer): void {
        /*  task id generation  */
        mcp.registerTool("ase_task_newid", {
            title: "ASE task id generation",
            description:
                "Determine the next free task id according to the task id scheme of the project " +
                "(the `project.task.idscheme` configuration, resp. the scheme registered in the task store), " +
                "by searching all existing task ids. The scheme is either `slug[:<words>]` (the first " +
                "`<words>` (default: 2) words of `title`, lower-cased and joined with `-`), " +
                "`seq[:<template>]` (the highest sequence number of all existing and ever removed ids plus one, rendered " +
                "through the sprintf-style `<template>` like `FOO-%03d`, `#%d`, or `%d` (the default)), " +
                "`flex[:<template>]` (like `seq`, but with the slug of `title` like for `slug:2` via `%s` " +
                "before or after the number, like `%d-%s` (the default) or `%s-%d`), or " +
                "`any` (the `proposal`, else derived from `title` like for `slug:2`). A slug or proposed id " +
                "which is already taken gets a numeric suffix `-2`, `-3`, etc. " +
                "Returns the `scheme`, the new `id`, and the regular expression `match` of all ids " +
                "conforming to the scheme (for `seq` and `flex` capturing the sequence number, for `slug` accepting " +
                "the numeric suffix). For schemes `seq` and `flex` the id is reserved (never handed out again), " +
                "for the other schemes it is not, so for allocating several ids at once pass the " +
                "already allocated ones as `taken`, and on the first save of the new task pass " +
                "`create: true` to `ase_task_save` to detect a concurrently created task with the same id.",
            inputSchema: {
                title: z.string().optional()
                    .describe("title of the new task (required for schemes `slug` and `flex`, ignored for scheme `seq`)"),
                proposal: z.string().optional()
                    .describe("proposed task id (used for scheme `any` only)"),
                taken: z.array(z.string()).optional()
                    .describe("task ids to consider as taken in addition to the existing ones (default: none)")
            },
            outputSchema: {
                scheme: z.string().describe("task id scheme of the project"),
                id:     z.string().describe("next free task id"),
                match:  z.string().describe("regular expression matching the ids conforming to the scheme")
            }
        }, async (args) => {
            try {
                const result = await Task.newId(this.log, args.title ?? "", args.proposal ?? "", args.taken ?? [])
                return {
                    structuredContent: result,
                    content:           [ { type: "text", text: JSON.stringify(result) } ]
                }
            }
            catch (err: unknown) {
                return mcpError(err)
            }
        })

        /*  task id get/set  */
        mcp.registerTool("ase_task_id", {
            title: "ASE task id get/set",
            _meta: { "anthropic/alwaysLoad": true },
            description:
                "Get or set the active ASE task `id` for a given `session`. " +
                "If `id` is provided, it sets the task id in the given `session`, " +
                "otherwise it returns the current task `id` of the `session`. " +
                "If a set `id` does not conform to the task id scheme of the project, the returned `text` " +
                "additionally carries a trailing `NOTICE: <info>` line.",
            inputSchema: {
                id: z.string().optional()
                    .describe("task identifier to set (allowed characters: A-Z, a-z, 0-9, '#', '_', '-'); " +
                        "if omitted, the current task id is returned"),
                session: z.string()
                    .describe("session identifier (allowed characters: A-Z, a-z, 0-9, '_', '-')")
            }
        }, async (args) => {
            try {
                if (args.id !== undefined) {
                    const warning = await Task.setId(this.log, args.session, args.id)
                    this.usage?.activate(args.session)
                    const msg = `OK: set active task id to "${args.id}" ` +
                        `for session "${args.session}"` + notice(warning)
                    return mcpText(msg)
                }
                const text = Task.getId(this.log, args.session)
                return mcpText(text)
            }
            catch (err: unknown) {
                return mcpError(err)
            }
        })
    }
}

