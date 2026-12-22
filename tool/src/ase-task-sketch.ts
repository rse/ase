/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

/*  the sketch of a task, a drawing board of the tool "sketchbook" of SketchBook, whose drawn pages
    hang on the task as SVG attachments (free of any transport, as the boards reach it through the
    service), where its book is accessed through the CLI of "sketchbook" only  */

import * as path        from "node:path"

import { execa }        from "execa"
import which            from "which"

import type Log                      from "./ase-lib-log.js"
import { Task }                      from "./ase-task.js"
import { TaskStoreConnect }          from "./ase-task-store-connect.js"
import { attachmentTime, typeParam } from "./ase-task-request.js"

/*  the timeout of "sketchbook" (which starts its local service on demand), the budget in bytes for
    the SVGs of all pages of a sketch together (as every plan operation transports the entire plan),
    and the SVG of the attachment of a just added page  */
const SKETCH_MS = 30 * 1000
const SVG_MAX   = 512 * 1024
const SVG_BLANK = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"1\" height=\"1\" viewBox=\"0 0 1 1\">" +
    "<rect width=\"1\" height=\"1\" fill=\"#ffffff\"/></svg>\n"

/*  a page of the book of a sketch, as listed by "sketchbook info --json" resp. (with its SVG
    rendering) by "sketchbook export --json"  */
type BookPage = { page: number, alias: string | null, blank: boolean }

/*  whether an attachment type is the one of the page of a sketch  */
const isSketchPage = (type: string): boolean =>
    /^image\/svg\+xml\s*;/i.test(type.trim()) && typeParam(type, "kind") === "sketch"

/*  the attachment type of the page of a sketch, and the page of such a type (null if none)  */
const pageType = (page: number): string => `image/svg+xml; kind="sketch"; page="${page}"`
export const sketchPageOf = (type: string): number | null => {
    const page = typeParam(type, "page")
    return isSketchPage(type) && /^[1-9]\d*$/.test(page) ? Number(page) : null
}

/*  fold the id of a task into the name of its book "task-<id>", which allows lower-case letters,
    digits, "_", and "-" only, so task ids differing only in case resp. in characters outside
    [a-z0-9_-] share a sketch (where "sketchbook" itself rejects a too long name)  */
const sketchBook = (id: string): string =>
    `task-${id.toLowerCase().replace(/[^a-z0-9_-]/g, "-")}`

/*  run "sketchbook" (which starts its local service on demand) with a command and its arguments on
    the book of a task (its book "task-<id>" on the shelf of the project, pinned to ".sketchbook/" of
    the project root), optionally on one of its pages, resolving its exit code and its JSON report
    (null if none), and the reason of a failure, resp. rejecting if it is not installed  */
type SketchbookRun = { code: number, data: unknown, reason: string }
const sketchbookRun = async (command: string, id: string, page?: number, args: string[] = []): Promise<SketchbookRun> => {
    await which("sketchbook").catch(() => {
        throw new Error("sketch: requires \"sketchbook\", which was not found in $PATH " +
            "(install it with \"npm install -g @rse/sketchbook\")")
    })
    const uri = `sk://project/${sketchBook(id)}${page !== undefined ? `#${page}` : ""}`
    const dir = path.join(TaskStoreConnect.projectRoot(), ".sketchbook")
    const res = await execa("sketchbook", [ command, "--json", ...args, "--project-dir", dir, uri ],
        { cwd: TaskStoreConnect.projectRoot(), env: { FORCE_COLOR: "0" }, timeout: SKETCH_MS, reject: false })
    let data: unknown = null
    try {
        data = JSON.parse(String(res.stdout)) as unknown
    }
    catch (_err: unknown) {
        /*  no JSON report (e.g. on a failure)  */
    }
    const stderr = String(res.stderr ?? "").trim()
    const reason = stderr !== "" ? stderr.split("\n").pop()! : `exit code ${res.exitCode ?? "none"}`
    return { code: res.exitCode ?? -1, data, reason }
}

/*  run "sketchbook" like "sketchbookRun", but resolving its JSON report only on success  */
const sketchbook = async (command: string, id: string, page?: number, args: string[] = []): Promise<unknown> => {
    const { code, data, reason } = await sketchbookRun(command, id, page, args)
    if (code !== 0)
        throw new Error(`sketch: "sketchbook" failed: ${reason}`)
    return data
}

/*  the pages of the book of a sketch, as listed by its index (none if the book is missing), in
    the order of the pages  */
const sketchIndex = async (id: string): Promise<BookPage[]> => {
    const { code, data, reason } = await sketchbookRun("info", id)
    if (code === 1)
        return []
    if (code !== 0)
        throw new Error(`sketch: "sketchbook" failed: ${reason}`)
    return [ ...(data as { index?: BookPage[] } | null)?.index ?? [] ].sort((a, b) => a.page - b.page)
}

/*  whether the sketch of a task is editable: "sketchbook" has to be installed, and the check of
    its book with "info" has to succeed, where a missing book (exit code 1) is fine only while no
    pages of a sketch are attached (as a new sketch creates it), so attached pages without their
    book (e.g. drawn in another working copy) are read-only  */
export const sketchEditable = async (id: string, attached: boolean): Promise<boolean> => {
    if (await which("sketchbook").catch(() => null) === null)
        return false
    if (!attached)
        return true
    return (await sketchbookRun("info", id)).code === 0
}

/*  open the sketch of a task, optionally on one of its pages, resolving the URL of its editor  */
export const sketchOpen = async (log: Log, id: string, page?: number): Promise<string> => {
    const url = (await sketchbook("open", id, page, [ "--no-open" ]) as { url?: { direct?: unknown } } | null)?.url?.direct
    if (typeof url !== "string" || !/^https?:\/\//.test(url))
        throw new Error("sketch: \"sketchbook\" failed: no editor URL reported")
    log.write("debug", `sketch: opened sketch of task "${id}" at ${url}`)
    return url
}

/*  add an empty page to the sketch of a task, together with its attachment of the blank SVG
    (removed again by "sketchAttach" while the page stays blank), where a blank last page is
    reused instead (so unused new pages do not pile up), resolving the page  */
export const sketchCreate = async (log: Log, id: string): Promise<number> => {
    const last  = (await sketchIndex(id)).at(-1)
    const blank = last?.blank === true
    const page  = last === undefined ? 1 : blank ? last.page : last.page + 1
    if (!blank)
        await sketchbook("create", id, page)
    const exists = await Task.updateRetry(log, id, (plan) => {
        if (plan.attachment.some((att) => att.Type === pageType(page)))
            return false
        const time = attachmentTime()
        plan.attachment.push({ Type: pageType(page), Desc: `#${page}`, Created: time, Modified: time, Data: SVG_BLANK })
        return true
    })
    if (!exists)
        throw new Error(`sketch: no task "${id}"`)
    log.write("debug", `sketch: added page ${page} to sketch of task "${id}"`)
    return page
}

/*  the SVGs of the pages of a sketch by their attachment type, each with its description  */
type Pages = Map<string, { desc: string, svg: string }>

/*  read the pages of the book of a sketch, leaving blank pages out, and pages beyond the budget
    (with a warning), and whether any page is drawn (as a sketch may be drawn in another working
    copy, where this one just has the empty book its opening created)  */
const sketchPages = async (log: Log, id: string): Promise<{ pages: Pages, drawn: boolean }> => {
    const pages = new Map() as Pages
    let   drawn = false
    let   rest  = SVG_MAX
    try {
        const exported = (await sketchIndex(id)).length > 0 ?
            await sketchbook("export", id, undefined, [ "--format", "svg" ]) as (BookPage & { svg: string })[] : []
        for (const { page, alias, blank, svg } of [ ...exported ].sort((a, b) => a.page - b.page)) {
            if (blank)
                continue
            drawn = true
            if (Buffer.byteLength(svg) > rest)
                log.write("warning", `sketch: page ${page} of task "${id}" exceeds the budget of ` +
                    `${SVG_MAX} bytes for all pages (not attached)`)
            else {
                rest -= Buffer.byteLength(svg)
                pages.set(pageType(page), { desc: `#${alias ?? page}`, svg })
            }
        }
    }
    catch (err: unknown) {
        const reason = err instanceof Error ? err.message : String(err)
        throw new Error(`sketch: cannot read the sketch of task "${id}": ${reason}`, { cause: err })
    }
    return { pages, drawn }
}

/*  attach the pages of the sketch of a task as SVG attachments (one per page, of the "Type" of its
    page and with its "Desc" being "#" plus its alias resp. number) in a single save, leaving the
    "Modified" key of the task alone, as the pages do not depend on its plan: an attachment is
    replaced in place (keeping its "Created" key) once its SVG changed, and removed once its page is
    gone, blank, or beyond the budget (if no page is drawn, only the one of a blank page), while the
    task is not written if nothing changed  */
export const sketchAttach = async (log: Log, id: string): Promise<void> => {
    const { pages, drawn } = await sketchPages(log, id)
    const exists = await Task.updateRetry(log, id, (plan) => {
        const time = attachmentTime()
        const kept = plan.attachment.filter((att) => !isSketchPage(att.Type ?? "")
            || (drawn ? pages.has(att.Type!) : att.Data !== SVG_BLANK))
        let   changed = kept.length !== plan.attachment.length
        plan.attachment = kept
        for (const [ type, { desc, svg } ] of pages) {
            const att = plan.attachment.find((a) => a.Type === type)
            if (att === undefined)
                plan.attachment.push({ Type: type, Desc: desc, Created: time, Modified: time, Data: svg })
            else if (att.Data !== svg || att.Desc !== desc)
                Object.assign(att, { Desc: desc, Modified: time, Data: svg })
            else
                continue
            changed = true
        }
        return changed
    })
    if (!exists)
        throw new Error(`sketch: no task "${id}"`)
}

