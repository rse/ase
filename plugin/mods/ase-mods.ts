/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

/*  Claude Code function hooks module ("mod", EARLY ACCESS):
    Hooking infrastructure, registering the function hooks and dispatching
    them into the grill table with its question and answer details
    ("ase-mods-task-grill.ts"), the decision matrix
    ("ase-mods-meta-evaluate.ts"), the intent help ("ase-mods-help-find.ts"),
    the synopsis form ("ase-mods-help-compose.ts"),
    the manual band ("ase-mods-help-show.ts"), the manpage browser
    ("ase-mods-help-browse.ts"), the hint band ("ase-mods-help-hint.ts"),
    the task band ("ase-mods-task-edit.ts"), the image and diagram
    rendering ("ase-mods-render-image.ts"), the thumbnail rendering
    ("ase-mods-render-thumbnail.ts"), the table rendering
    ("ase-mods-render-table.ts"), the reference rendering
    ("ase-mods-render-refs.ts"), the cache controller
    ("ase-mods-cache.ts"), the turn adjusting ("ase-mods-turn-adjust.ts"),
    the skill check ("ase-mods-skill-check.ts"), and the activity pane
    ("ase-mods-activity.ts").
    As the engine loads only a module spelling "on", "$", and "next" literally,
    this is the only module touching the engine, and it binds the engine
    services needed by the other modules as plain functions.  */

import type { Register, PromptBox, EngineInterface } from "claude-code"
import { type Band, type Engine, TRIGGER, decode, pressed } from "./ase-mods-common"
import { modGrill, TOOL as DETAILS } from "./ase-mods-task-grill"
import { modEvaluate }        from "./ase-mods-meta-evaluate"
import { modHelpFind }        from "./ase-mods-help-find"
import { modHelpCompose }     from "./ase-mods-help-compose"
import { modHelpShow }        from "./ase-mods-help-show"
import { modHelpBrowse }      from "./ase-mods-help-browse"
import { modHelpHint }        from "./ase-mods-help-hint"
import { modTaskEdit, TOOL }  from "./ase-mods-task-edit"
import { modRenderImage, TOOL as IMAGE, DIAGRAM, graphics } from "./ase-mods-render-image"
import { modRenderThumbnail } from "./ase-mods-render-thumbnail"
import { modRenderTable }     from "./ase-mods-render-table"
import { modRenderRefs, type Opener } from "./ase-mods-render-refs"
import { modCacheControl, type Controller, COMMAND as CACHE } from "./ase-mods-cache"
import { modTurnAdjust }      from "./ase-mods-turn-adjust"
import { modActivity, COMMAND as ACTIVITY, PANE } from "./ase-mods-activity"
import { checkSkill, SKILL }  from "./ase-mods-skill-check"

/*  bind the engine services of the cache controller (at the top level of this
    module, as the engine follows "$" only into such a function)  */
const controller = ($: EngineInterface): Controller => ({
    now:        () => $.clock.now(),
    invalidate: () => $.ui.invalidate("ui.render"),
    ask:        (question, options) => $.ui.ask(question, options),
    fork:       (prompt) => $.model.fork({ prompt }),
    ping:       (prompt, maxTokens, timeoutMs) => $.model.complete({ from: {}, prompt, maxTokens, timeoutMs }),
    config:     async (scope) => {
        type Entries = { entries?: { key: string, value: string }[] }
        const result = await $.mcp.call("plugin_ase_ase", "ase_config_list", { scope })
        const block  = result.content.find((c) => c.type === "text")
        const text   = block !== undefined && "text" in block ? String(block.text) : ""
        if (result.isError)
            throw new Error(`ase_config_list failed: ${text}`)
        const entries = (result.structuredContent as Entries | undefined)?.entries
            ?? (text !== "" ? (JSON.parse(text) as Entries).entries : undefined) ?? []
        return Object.fromEntries(entries.map((entry) => [ entry.key, entry.value ]))
    },
    usage:      () => $.session.usage(),
    setting:    () => $.settings.read({ key: "promptCacheTtl" }),
    compact:    () => $.session.compact({}),
    notify:     (text) => $.ui.notify(text, { title: "ASE: Prompt Cache" }),
    every:      (ms, fn) => $.clock.every(ms, fn)
})

/*  bind the engine service of the hint band for the option aliases and option
    defaults of a skill, an MCP tool app-only (hidden from the model) under Claude
    Code 2.1.353+ only, as an older one ignores "asApp" and calls it plainly (at the top
    level of this module, as the engine follows "$" only into such a function)  */
const tuning = ($: EngineInterface): Engine["tuning"] => async (skill) => {
    type Tuning  = Awaited<ReturnType<Engine["tuning"]>>
    const result = await $.mcp.call("plugin_ase_ase", "ase_alias_tuning", { name: skill }, { asApp: true })
    const block  = result.content.find((c) => c.type === "text")
    const text   = block !== undefined && "text" in block ? String(block.text) : ""
    if (result.isError)
        throw new Error(`ase_alias_tuning failed: ${text}`)
    return (result.structuredContent as Tuning | undefined) ?? JSON.parse(text) as Tuning
}

/*  bind the engine service of the skill check for the guidance level, where, as in
    the session start hook, an explicitly configured value wins over the environment
    variable, and hence the always present built-in default is skipped (at the top
    level of this module, as the engine follows "$" only into such a function)  */
const guidance = ($: EngineInterface) => async (): Promise<string | undefined> => {
    type Entries = { entries?: { key: string, value: string, scope: string }[] }
    const scope  = `session:${await $.session.id()}`
    const result = await $.mcp.call("plugin_ase_ase", "ase_config_list", { scope })
    const block  = result.content.find((c) => c.type === "text")
    const text   = block !== undefined && "text" in block ? String(block.text) : ""
    if (result.isError)
        throw new Error(`ase_config_list failed: ${text}`)
    const config = (result.structuredContent as Entries | undefined) ?? JSON.parse(text) as Entries
    const entry  = config.entries?.find((entry) => entry.key === "agent.guidance" && entry.scope !== "default")
    return entry?.value ?? await $.env.get("ASE_GUIDANCE_LEVEL")
}

/*  the task band kept with the conversation (see "../types/ase.d.ts")  */
const BAND= { plugin: "ase", key: "taskBand" } as const

/*  bind the engine services of the task band (at the top level of this module,
    as the engine follows "$" only into such a function)  */
const banding = ($: EngineInterface): Pick<Engine, "load" | "every" | "invalidate" | "keep" | "sleep"> => ({
    invalidate: () => $.ui.invalidate("ui.render"),
    every:      (ms, fn) => $.clock.every(ms, fn),
    sleep:      (ms) => $.clock.sleep(ms),
    load:       async (id) => (await $.tool.call({ tool: "mcp__plugin_ase_ase__ase_task_load",
        id, variant: "source", tag: true })).text ?? "",
    keep:       (band) => {
        $.state.set(BAND, band, { lasts: "transcript" }).catch(() => {
            /*  ignore a value which cannot be kept  */
        })
    }
})

/*  bind the engine services of the reference rendering (at the top level of
    this module, as the engine follows "$" only into such a function)  */
const opener = ($: EngineInterface): Opener => ({
    config: async () => controller($).config(`session:${await $.session.id()}`),
    run:    (argv) => $.process.run(argv),
    toast:  (text) => $.ui.toast(text),
    cwd:    () => $.session.cwd(),
    root:   () => $.session.root(),
    home:   () => $.env.get("HOME"),
    file:   async (path) => (await $.fs.stat(path)).kind === "file"
})

/*  read the pixel size of a terminal cell, as the terminal last told the engine,
    resp. nothing inside tmux or for an engine not serving it (at the top level of
    this module, as the engine follows "$" only into such a function)  */
const cellPixels = async ($: EngineInterface): Promise<{ width: number, height: number } | undefined> => {
    const cell = (await $.state.get({ plugin: "engine", key: "cellPixels" }).catch(() => undefined))?.value
    return cell !== undefined && cell.width > 0 && cell.height > 0 ? cell : undefined
}

/*  function hook registration entry point  */
export const register: Register = (on, options) => {
    /*  allow the rendering to be disabled without disabling the plugin  */
    if (options.enabled === false)
        return

    /*  the grill table, the decision matrix, the intent help, the synopsis form,
        the manual band, the manpage browser, the hint band, the task band, the
        image rendering, the thumbnail rendering, the table rendering, the
        reference rendering, the cache controller, and the turn adjusting  */
    const grill    = modGrill()
    const evaluate = modEvaluate()
    const intent   = modHelpFind()
    const skill    = modHelpCompose()
    const manual   = modHelpShow()
    const browse   = modHelpBrowse()
    const hint     = modHelpHint()
    const task     = modTaskEdit()
    const image    = modRenderImage()
    const thumb    = modRenderThumbnail()
    const table    = modRenderTable()
    const refs     = modRenderRefs()
    const cache    = modCacheControl()
    const adjust   = modTurnAdjust()
    const activity = modActivity()

    /*  whether the terminal can show inline images (assumed until probed),
        else the image rendering shows the text art of the images  */
    let probed = Promise.resolve(true)

    /*  settle whether the terminal renders fullscreen, as its drawings tell
        (for a terminal showing inline images under the fullscreen rendering only)  */
    let layout: (fullscreen: boolean) => void = () => {}

    /*  whether the session runs in the interactive terminal (where the task band
        exists), and the task band kept with the conversation raised ahead of it  */
    let terminal = false
    let kept: { id: string, sections: string } | null | undefined

    /*  provide the tools of the task band, the answer details of the grill table,
        and the image and diagram rendering where a person sees the band, the
        details, resp. the image only (the diagram rendering only where the terminal
        can show inline images, as a diagram in text art is illegible), so the
        absence of the first tells "ase-task-edit --interactive" that no band exists,
        resp. the absence of the others tells the skills to provide no details
        resp. to render ASCII diagrams instead, poll the prompt for pasted
        images only where the terminal can show their thumbnails as inline images,
        and tell the turn adjusting whether a person is at the prompt, where a
        terminal showing inline images under the fullscreen rendering only waits
        for a drawing telling the rendering (without holding the event)  */
    on("session.start", async ($, e, next) => {
        if (e.isInteractive && e.surface === "terminal") {
            const fullscreen = new Promise<boolean>((resolve) => {
                layout = resolve
                $.clock.after(10 * 1000, () => resolve(false))
            })
            probed = graphics({
                tmux:               await $.env.get("TMUX"),
                sty:                await $.env.get("STY"),
                term:               await $.env.get("TERM"),
                termProgram:        await $.env.get("TERM_PROGRAM"),
                termProgramVersion: await $.env.get("TERM_PROGRAM_VERSION"),
                lcTerminal:         await $.env.get("LC_TERMINAL"),
                lcTerminalVersion:  await $.env.get("LC_TERMINAL_VERSION"),
                kitty:              await $.env.get("KITTY_WINDOW_ID"),
                ghostty:            await $.env.get("GHOSTTY_RESOURCES_DIR"),
                remote:             (await $.env.get("SSH_CONNECTION")) ?? (await $.env.get("SSH_TTY"))
                    ?? (await $.env.get("WSL_DISTRO_NAME")),
                os:                 await $.env.get("OS"),
                forced:             await $.env.get("CLAUDE_CODE_FORCE_TERMINAL_IMAGES")
            }, async () => (await $.process.run([ "tmux", "display", "-p",
                "#{allow-passthrough}\t#{client_termtype}\t#{client_termname}\t#{focus-events}" ])).stdout)
                .then((support) => support === "fullscreen" ? fullscreen : support === "always")
            await $.tool.register(TOOL)
            await $.tool.register(DETAILS)
            await $.tool.register(IMAGE)
            terminal = true
            if (kept !== undefined)
                task.restore(kept, banding($)).catch(() => {
                    /*  ignore a task band which cannot be restored  */
                })
            probed.then(async (shown) => {
                if (!shown)
                    return
                await $.tool.register(DIAGRAM)
                thumb.start({
                    every:      (ms, fn) => $.clock.every(ms, fn),
                    sleep:      (ms) => $.clock.sleep(ms),
                    prompt:     () => $.prompt.read(),
                    invalidate: () => $.ui.invalidate("ui.render"),
                    session:    () => $.session.id(),
                    entries:    (dir) => $.fs.list(dir),
                    exists:     (path) => $.fs.exists(path),
                    run:        (argv) => $.process.run(argv),
                    tmpdir:     () => $.env.get("CLAUDE_CODE_TMPDIR"),
                    rasterize:  (args) => $.mcp.call("plugin_ase_ase", "ase_rasterize", args),
                    bytes:      async (file) => (await $.fs.read(file, { as: "bytes" })).base64,
                    blit:       (args) => $.ui.blit(args)
                })
            }).catch(() => {
                /*  ignore inline images which cannot be set up  */
            })
        }
        adjust.session(e.isInteractive)
        await $.command.register(CACHE)
        await $.command.register(ACTIVITY)
        await cache.start({ id: await $.session.id(), interactive: e.isInteractive }, controller($))
        return next(e)
    })

    /*  track the cache of the session: its new id after "/clear", a resume, or
        a fork (whose cache is unknown), its end, its turns, its requests (whether
        they read or rewrote the cache), its compactions, and its status line figures,
        and adjust the turns of the prefixed prompts: their requests, the subagents
        they start, and the model named under their answers  */
    on("classic.SessionStart", { source: [ "clear", "resume", "fork" ] }, async ($, e, next) => {
        cache.restart(await $.session.id())
        return next(e)
    })
    on("session.end", ($, e, next) => {
        cache.end(e.reason === "clear" || e.reason === "resume")
        return next(e)
    })
    on("turn.start", async ($, e, next) => {
        if (e.agentId === undefined) {
            adjust.start(e.turnId)
            activity.turn()
            await cache.turnStart(controller($))
        }
        return next(e)
    })
    on("turn.step", async function* ($, e, next) {
        const startedAt = await $.clock.now()
        const result    = yield* next(adjust.step(e))
        if (e.agentId === undefined && result.usage !== null)
            cache.step(result.usage, startedAt, await $.clock.now(),
                (await $.session.usage().catch(() => undefined))?.promptCache)
        return result
    })
    on("agent.spawn", async ($, e, next) => {
        const spawn  = adjust.spawn(e)
        const result = await next(spawn.input)
        if (result.deny === undefined && result.agentId !== undefined)
            spawn.started(result.agentId)
        return result
    })
    on("turn.complete", async ($, e, next) => {
        const adjusted = e.agentId === undefined ? adjust.complete(e.turnId) : undefined
        const result   = await next(e)
        if (e.agentId === undefined)
            await cache.complete(controller($))
        return adjust.answered(e, result, adjusted)
    })
    on("session.compact", async ($, e, next) => {
        const result = await next(e)
        if (e.agentId === undefined && e.trigger !== "precompute" && result.skip === undefined)
            cache.compacted(result.tokensAfter)
        return result
    })
    on("session.measure", ($, e, next) => {
        cache.figures(e)
        return next(e)
    })
    /*  hide the bookkeeping of the skills in the transcript (terminal only)  */
    on("ui.render", { component: "AssistantMessage", surface: "terminal" }, ($, e, next) => {
        const text = e.props.isSummary === true ? activity.thought(e.requestId, e.props.text) : activity.message(e.requestId, e.props.text)
        return text === e.props.text ? next(e)
            : text === "" ? $.ui.resolve(e).Box({ children: [] })
                : next({ ...e, props: { ...e.props, text } })
    })
    on("ui.render", { component: "ToolGroup", surface: "terminal" }, ($, e, next) =>
        e.props.isCallsOnly === true && activity.calls(e.requestId, e.props.calls, e.props.isExpanded) ?
            $.ui.resolve(e).Box({ children: [] }) : next(e))
    on("ui.render", { component: "ToolUse", surface: "terminal" }, ($, e, next) =>
        activity.calls(e.requestId, [ e.props ], e.props.isExpanded === true) ?
            $.ui.resolve(e).Box({ children: [] }) : next(e))
    on("ui.render", { component: "ToolResult", surface: "terminal", props: { tool: "Skill" } }, ($, e, next) =>
        !e.props.isErrored && e.props.isExpanded !== true
            && /^ase:/.test(String((e.props.output as { commandName?: string } | undefined)?.commandName)) ?
            $.ui.resolve(e).Box({ children: [] }) : next(e))

    /*  show resp. hide the bookkeeping of the skills in a pane on request  */
    on("command.run", { command: ACTIVITY.name }, async ($) => {
        if ((await $.ui.panes()).some((pane) => pane.id === PANE))
            await $.ui.close({ id: PANE })
        else
            await $.ui.open({ id: PANE, title: "ASE Activity" })
        return {}
    })
    on("ui.render", { component: "Pane", surface: "terminal", requestId: PANE }, ($, e) =>
        activity.pane($.ui.resolve(e)))

    /*  serve the command of the cache controller  */
    on("command.run", { command: CACHE.name }, async ($, e) => {
        const text = await cache.command(e.args, controller($))
        return text !== "" ? { text } : {}
    })

    /*  answer a skill command with invalid options or "--help" in place of the
        skill (without a model turn), else, also on a failed check, run the skill  */
    on("command.run", { command: SKILL }, async ($, e, next) => {
        const answer = await checkSkill(e.command, e.args, {
            read:     (file) => $.fs.read(`${$.plugin.root}/${file}`),
            getopt:   (args) => $.mcp.call("plugin_ase_ase", "ase_getopt", args),
            guidance: guidance($)
        }).catch(() => undefined)
        return answer !== undefined ? { ...answer, isTextDisplayOnly: true } : next(e)
    })

    /*  add the label of the cache controller to the footer: on the terminal
        as an own tree of the other modes and the label over two or three lines,
        elsewhere as one more mode  */
    on("ui.render", { component: "SessionMode" }, ($, e, next) => {
        const label = cache.footer()
        if (label === undefined)
            return next(e)
        else if (e.surface !== "terminal")
            return next({ ...e, props: { ...e.props, modes: [ ...e.props.modes, label.join(" ") ] } })
        const { Box, Text } = $.ui.resolve(e)
        const lines = e.props.modes.length > 0 ? [ e.props.modes.join(" & "), ...label ] : label
        return Box({ flexDirection: "column", alignItems: "flex-end",
            children: lines.map((line) => Text({ dimColor: true, children: line })) })
    })

    /*  name the adjustment of the running turn in the spinner, resp. the one
        of the draft before the hint line under the prompt (terminal only)  */
    on("ui.render", { component: "Spinner" }, ($, e, next) =>
        next({ ...e, props: { ...e.props, word: adjust.spinner(e.props.word) } }))
    on("ui.render", { component: "PromptHint", surface: "terminal" }, async ($, e, next) =>
        adjust.hint(e, $.ui.resolve(e), await next(e)))

    /*  serve the tool of the task band, which needs no permission, as it just
        shows a task, and whose loading of the task is as harmless  */
    on("tool.check", { tool: "mcp__ase__ase_task_band" }, () => ({ decision: "allow" }))
    on("tool.call", { tool: "mcp__ase__ase_task_band" }, async ($, e) => ({
        result: await task.open(String(e.id), String(e.sections ?? ""), banding($))
    }))

    /*  bring back resp. close the task band kept with the conversation, once the
        engine raises its value again (on a resume, a fork, a rewind, or a compaction,
        where the value raised for an own write leaves the band as it stands), but
        only in the interactive terminal, the band's only place (so a value raised
        ahead of the start of the session waits for it), without holding the event  */
    on("state.set", { plugin: "ase", key: "taskBand" }, ($, e, next) => {
        if (terminal)
            task.restore(e.value, banding($)).catch(() => {
                /*  ignore a task band which cannot be restored  */
            })
        else
            kept = e.value
        return next(e)
    })

    /*  serve the tool of the question and answer details of the grill table, which needs no
        permission, as it just takes the details for revealing them on hovering  */
    on("tool.check", { tool: "mcp__ase__ase_mods_grill_details" }, () => ({ decision: "allow" }))
    on("tool.call", { tool: "mcp__ase__ase_mods_grill_details" }, ($, e) => {
        const result = grill.provide(e.details, e.rationales, e.questions)
        $.ui.invalidate("ui.render")
        return { result }
    })

    /*  serve the tools of the image and diagram rendering, which need no
        permission, as they just show an image, and whose rendering and
        rasterizing of the image is as harmless  */
    for (const tool of [ "mcp__ase__ase_mods_render_image", "mcp__ase__ase_mods_diagram" ] as const) {
        on("tool.check", { tool }, () => ({ decision: "allow" }))
        on("tool.call", { tool }, async ($, e) => {
            const cell = await cellPixels($)
            return { result: await image.call(tool, e.tool_use_id, e, {
                rasterize: (args) => $.mcp.call("plugin_ase_ase", "ase_rasterize", args),
                diagram:   (args) => $.mcp.call("plugin_ase_ase", "ase_diagram", args),
                bytes:     async (file) => (await $.fs.read(file, { as: "bytes" })).base64,
                graphics:  () => probed,
                cell:      () => cell
            }) }
        })
    }

    /*  draw nothing for a call of the tool of the answer details of the grill
        table, resp. the image below the row of a call of the tools of the image
        and diagram rendering (terminal only), for the pixel size of the cells
        read while drawing (so a change of it, usually also changing the viewport
        width, draws and rasterizes the image again)  */
    on("ui.render", { component: "ToolUse", surface: "terminal" }, async ($, e, next) => {
        const drawn = await next(e)
        const cell  = /^mcp__ase__ase_mods_(?:render_image|diagram)$/.test(e.props.tool) ? await cellPixels($) : undefined
        return grill.hide(e.props.tool, e.props.isErrored, $.ui.resolve(e)) ?? image.render(e, $.ui.resolve(e), drawn, {
            rasterize:  (args) => $.mcp.call("plugin_ase_ase", "ase_rasterize", args),
            diagram:    (args) => $.mcp.call("plugin_ase_ase", "ase_diagram", args),
            bytes:      async (file) => (await $.fs.read(file, { as: "bytes" })).base64,
            graphics:   () => probed,
            cell:       () => cell,
            invalidate: () => $.ui.invalidate("ui.render"),
            sleep:      (ms) => $.clock.sleep(ms),
            blit:       (args) => $.ui.blit(args)
        }) ?? drawn
    })

    /*  draw nothing for the answer of a call of the tool of the answer details of
        the grill table, resp. the notice of a call of the tools of the image and
        diagram rendering dimmed, or nothing while the border of the shown image
        carries it, resp. the output of a shell command with its references as
        links (terminal only)  */
    on("ui.render", { component: "ToolResult", surface: "terminal" }, async ($, e, next) =>
        grill.hide(e.props.tool, e.props.isErrored, $.ui.resolve(e)) ?? image.result(e, $.ui.resolve(e))
            ?? await refs.result(e, $.ui.resolve(e), opener($)) ?? next(e))

    /*  the bands above the prompt (the synopsis form, the intent band, and the
        manpage browser, opened in this order), the shown one (as at most one is
        shown at a time), and closing all of them resp. the shown one on a failure
        (determining the prompt to restore)  */
    const bands: Band[] = [ skill, intent, browse ]
    const shown         = () => bands.find((band) => band.active())
    const reset         = () => bands.forEach((band) => band.reset())
    const cancel        = () => shown()?.cancel()

    /*  the generation of the latest submission (ending any older refilling of the prompt)  */
    let submissions = 0

    /*  handle the still unsubmitted prompt of the user: while the intent band,
        the synopsis form, or the manpage browser is shown, every edit is a key of
        it, else act on the typed trigger suffix at the end of the prompt only
        (toggling the manual band for a skill command with "//", resp. showing the
        synopsis form for a skill command with a manual page with "!!", else arming
        the matching of the prompt as an intent with "!!", resp. showing the manpage
        browser for any other prompt with "//", resp. dropping the diff of the task
        band with "##"), close the manual band once the
        prompt left its skill command or another band opened, track the skill
        command of the hint band, track the picks of the grill table inside
        the edited prompt while no band is shown, and track and highlight the
        prefix of the turn adjusting  */
    on("prompt.edit", async ($, e, next) => {
        const band  = shown()
        const paged = manual.active()
        const read  = (file: string) => $.fs.read(`${$.plugin.root}/${file}`)
        const dirs  = async (dir: string) => (await $.fs.list(`${$.plugin.root}/${dir}`))
            .filter((entry) => entry.kind === "dir" || entry.isLink).map((entry) => entry.name)
        const open  = async (box: PromptBox) =>
            await manual.toggle(box, { read }) ?? await skill.open(box, { read, tuning: tuning($) }) ?? intent.open(box, {
                read,
                invalidate: () => $.ui.invalidate("ui.render"),
                fork:       (prompt) => $.model.fork({ prompt }),
                complete:   (request) => $.model.complete(request),
                sleep:      (ms) => $.clock.sleep(ms)
            }) ?? await browse.open(box, { read, dirs }) ?? box
        let box: PromptBox
        if (band !== undefined) {
            const result = band.edit(decode(e))
            box = typeof result !== "string" ? result :
                await next({ ...e, text: result, cursor: result.length, start: result.length, end: result.length })

            /*  switch over from a closed band to another one by the trigger it left in the prompt  */
            if (shown() === undefined && TRIGGER.test(box.text))
                box = await open(box)
        }
        else {
            box = await next(e)
            const stripped = task.edit(box, e.inputText)
            if (stripped !== box) {
                box = stripped
                $.ui.invalidate("ui.render")
            }
            if (/[!/]$/.test(e.inputText) && box.cursor === box.text.length && TRIGGER.test(box.text))
                box = await open(box)
        }
        manual.track(box.text)
        if (shown() !== undefined)
            manual.reset()
        const hinted   = await hint.track(box.text, { read, tuning: tuning($) })
        const adjusted = adjust.track(box.text)
        if (shown() !== undefined || grill.track(box.text) || band !== undefined || paged || manual.active() || hinted
            || adjusted)
            $.ui.invalidate("ui.render")

        /*  poll the prompt for its pasted images once the edit landed in it  */
        $.clock.after(20, () => thumb.poke())
        return adjust.decorate(box)
    }).catch(($, e, next) => {
        /*  close a failed intent band resp. synopsis form and restore the prompt
            resp. the command as typed (instead of the held prompt), else let the
            edit pass  */
        const text = cancel()
        $.ui.invalidate("ui.render")
        return text !== undefined ? { text, cursor: text.length } : next(e)
    })

    /*  track the skill command of the hint band also on a change of the prompt
        without an edit (like an accepted completion of the typeahead, a recalled
        history entry, or an undo), while no other band is shown, and poll the
        prompt for its pasted images  */
    on("prompt.change", async ($, e, next) => {
        const result = await next(e)
        thumb.poke()
        const read   = (file: string) => $.fs.read(`${$.plugin.root}/${file}`)
        if (shown() === undefined && await hint.track(e.text, { read, tuning: tuning($) }))
            $.ui.invalidate("ui.render")
        return result
    })

    /*  while the intent band, the synopsis form, or the manpage browser is shown,
        take the plain keys pressed at the prompt which the editor would take as a
        move, a deletion (both raising no edit at either end of the prompt), a
        scrolling of the transcript, resp. a submission, and operate the band by
        them, refilling the prompt without waiting for it (as the key goes on to
        the editor after 50 ms), else let the manual band take ESCAPE and the page
        keys, with the keys spelled literally (so the engine raises no wait for
        any other key)  */
    on("ui.key", { component: "Prompt", key: [ "return", "escape", "left", "right", "up", "down",
        "pageup", "pagedown", "backspace", "delete" ] }, ($, e, next) => {
        if (e.ctrl === true || e.meta === true || e.shift === true)
            return next(e)
        const band = shown()
        if (band === undefined) {
            if (!manual.press(pressed(e.key)))
                return next(e)
            $.ui.invalidate("ui.render")
            return {}
        }
        const result = band.edit(pressed(e.key))
        const box    = typeof result === "string" ? { text: result, cursor: result.length } : result
        $.ui.invalidate("ui.render")
        $.prompt.fill({ text: box.text, cursor: box.cursor }).then((filled) => {
            if (shown() === undefined) {
                grill.refresh(filled.text)
                $.ui.invalidate("ui.render")
            }
        }).catch(() => {
            /*  ignore a prompt which is no longer accessible  */
        })
        return {}
    }).catch(($, e, next) => {
        /*  close a failed intent band resp. synopsis form, restore the prompt
            resp. the command as typed, and let the key pass  */
        const text = cancel()
        $.ui.invalidate("ui.render")
        if (text !== undefined)
            $.prompt.fill({ text }).catch(() => {
                /*  ignore a prompt which is no longer accessible  */
            })
        return next(e)
    })

    /*  operate the synopsis form resp. the intent band, else scroll the manual
        page, else the task, in the band, by the wheel, and never let the engine
        move the window over our (overflowing) band, even while it takes no scrolling  */
    on("ui.scroll", { component: "AbovePrompt" }, ($, e, next) => {
        if (!bands.some((band) => band.scroll(e)) && !manual.scroll(e) && !task.scroll(e))
            return shown() === undefined && !manual.active() ? next(e) : {}
        $.ui.invalidate("ui.render")
        return {}
    }).catch(($, e, next) =>
        /*  let a failed scrolling of the synopsis form, the intent band, resp. the manual page pass  */
        next(e))

    /*  operate the intent band and the synopsis form by RETURN, resp. freeze the
        picks in the latest table and close the intent band and the synopsis form
        once the prompt is submitted  */
    on("prompt.submit", async ($, e, next) => {
        /*  while the intent band or the synopsis form is shown, RETURN at the prompt
            (which usually arrives as a pressed key of the band instead, so this is
            the fallback only) is a key of it, entering nothing and refilling the
            prompt (immediately, and again whenever the submission cleared it or
            restored the submitted prompt, as a duplicate of or next to the refilled
            one, within a grace period)  */
        const band = shown()
        if (band !== undefined && e.origin.kind === "composer") {
            const text = band.submit()
            const generation = ++submissions
            $.ui.invalidate("ui.render")
            const fill = async () => {
                const box = await $.prompt.fill({ text })
                if (shown() === undefined) {
                    grill.refresh(box.text)
                    $.ui.invalidate("ui.render")
                }
            }
            const refill = async () => {
                await fill()
                const prompt    = text.trim()
                const submitted = e.text.trim()
                for (const ms of [ 25, 50, 100, 200, 400 ]) {
                    await $.clock.sleep(ms)
                    const box = (await $.prompt.read()).text
                    if (generation !== submissions)
                        return
                    if (box === "" || box.indexOf(prompt) !== box.lastIndexOf(prompt)
                        || (submitted !== prompt && box.includes(submitted)))
                        await fill()
                }
            }
            refill().catch(() => {
                /*  ignore a prompt which is no longer accessible  */
            })
            return { text: e.text }
        }

        /*  let any other submission (like a task notification) pass while the
            intent band or the synopsis form is shown, as it leaves the held
            prompt in place  */
        if (band !== undefined)
            return next(e)

        /*  ask before a big cold prompt cache is rewritten, and keep the prompt
            for a later sending, if it was cancelled  */
        if (!await cache.guard(e, controller($))) {
            $.clock.after(50, () => {
                $.prompt.fill({ text: e.text }).catch(() => {
                    /*  ignore a prompt which is no longer accessible  */
                })
            })
            return { drop: "cancelled before a cold prompt cache rewrite" }
        }

        submissions++
        grill.submit(e.text)
        reset()
        manual.reset()
        hint.reset()
        thumb.reset()
        task.submit(e.text, banding($))
        $.ui.invalidate("ui.render")

        /*  adjust the turn of a prefixed prompt (stripping its prefix)  */
        const adjusted = adjust.submit(e)
        if (adjusted.toast !== undefined)
            $.ui.toast(adjusted.toast)
        const result = await next(adjusted.input)
        if (result.drop !== undefined)
            adjust.drop()
        return result
    }).catch(($, e, next) =>
        /*  never let a failed RETURN of the intent band or synopsis form enter the prompt  */
        next.called || shown() === undefined ? next(e) :
            { drop: "intent band or synopsis form failed" })

    /*  redraw the replies which contain a grilling table, a decision matrix, a
        table the engine draws vertically for a too narrow terminal, or links
        resp. references to link (terminal only), where the chain beneath runs,
        although its drawing is replaced by us (but this at least silences a
        warning in the debug output of Claude Code)  */
    on("ui.render", { component: "AssistantMessage", surface: "terminal" }, async ($, e, next) => {
        const drawn      = await next(e)
        const ui         = $.ui.resolve(e)
        const invalidate = () => $.ui.invalidate("ui.render")
        return grill.render(e, ui, {
            invalidate,
            prompt:     () => $.prompt.read(),
            fill:       (text) => $.prompt.fill({ text })
        }) ?? evaluate.render(e, ui, { invalidate }) ?? table.render(e, ui)
            ?? await refs.render(e, ui, opener($)) ?? drawn
    })

    /*  draw the intent band resp. the synopsis form, else the manual page, else
        the task, else the thumbnails of the pasted images above the argument hint,
        else above the cache escalation (on top of the drawing beneath), into the
        band above the prompt (terminal only), with the thumbnails laid out for the
        pixel size of the cells read while drawing (only when it comes to them)  */
    on("ui.render", { component: "AbovePrompt", surface: "terminal" }, async ($, e, next) => {
        const drawn = await next(e)
        const ui    = $.ui.resolve(e)
        image.track(e.viewport)
        if (e.viewport?.isFullscreen !== undefined)
            layout(e.viewport.isFullscreen)
        const band = shown()?.render(e, ui) ?? manual.render(e, ui) ?? task.render(e, ui)
        if (band !== undefined)
            return band
        const cell = await cellPixels($)
        return thumb.render(e, ui, hint.render(e, ui) ?? cache.render(e, ui, drawn, controller($)) ?? drawn, {
            sleep: (ms) => $.clock.sleep(ms),
            blit:  (args) => $.ui.blit(args),
            cell:  () => cell
        })
    }).catch(($, e, next) => {
        /*  close a failed intent band resp. synopsis form, restore the prompt
            resp. the command as typed (instead of the held prompt), resp. close
            a failed manual band, task band, hint band, and thumbnails, and keep the
            drawing beneath  */
        const text = cancel()
        if (text === undefined) {
            manual.reset()
            task.reset()
            hint.reset()
            thumb.reset()
        }
        else
            $.prompt.fill({ text }).catch(() => {
                /*  ignore a prompt which is no longer accessible  */
            })
        return next(e)
    })

    /*  drop the one-line (and hence usually truncated) argument hint of the
        skills from the typeahead and "/help", as the hint band shows it entirely  */
    on("command.describe", async ($, e, next) => {
        const result  = await next(e)
        const command = SKILL.exec(e.command)
        const read    = (file: string) => $.fs.read(`${$.plugin.root}/${file}`)
        if (command === null || await hint.synopsis(command[1]!, { read }) === undefined)
            return result
        return { description: result.description, isHidden: result.isHidden }
    })
}

