/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

/*  the sketch of a task, a drawing board of the tool "sketchbook" of SketchBook, whose drawn pages
    hang on the task as SVG attachments (free of any transport, as the boards reach it through the
    service)  */

import * as fs          from "node:fs"
import * as path        from "node:path"

import { execa }        from "execa"
import which            from "which"

import type Log         from "./ase-lib-log.js"
import { Task }         from "./ase-task.js"
import { attachmentTime, typeParam } from "./ase-task-request.js"

/*  the timeout of "sketchbook" (which starts its local service on demand), the length limit of the
    names of its books, the budget in bytes for the SVGs of all pages of a sketch together (as a
    remote task store takes a plan of at most 1 MiB), the files of the pages of a book, and the SVG
    of a blank page  */
const SKETCH_MS = 30 * 1000
const BOOK_MAX  = 64
const SVG_MAX   = 512 * 1024
const PAGE_RE   = /^(\d+)(?:-([a-z][a-z0-9_-]*))?\.svg$/
const SVG_BLANK = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"1\" height=\"1\" viewBox=\"0 0 1 1\">" +
    "<rect width=\"1\" height=\"1\" fill=\"#ffffff\"/></svg>\n"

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
    [a-z0-9_-] share a sketch  */
const sketchBook = (id: string): string => {
    const book = `task-${id.toLowerCase().replace(/[^a-z0-9_-]/g, "-")}`
    if (book.length > BOOK_MAX)
        throw new Error(`sketch: task id "${id}" cannot name a sketch`)
    return book
}

/*  run "sketchbook" (which starts its local service on demand) with a command on the book of a
    task (its book "task-<id>" on the shelf of the project, which "sketchbook" keeps below
    ".sketchbook/" of the project root), optionally on one of its pages, resolving its JSON report  */
const sketchbook = async (command: string, id: string, page?: number): Promise<unknown> => {
    await which("sketchbook").catch(() => {
        throw new Error("sketch: requires \"sketchbook\", which was not found in $PATH " +
            "(install it with \"npm install -g @rse/sketchbook\")")
    })

    /*  outside of a Git working copy, a running "sketchbook" service falls back to its own project  */
    if (!fs.existsSync(path.join(Task.projectRoot(), ".git")))
        throw new Error("sketch: requires a Git working copy")

    const uri = `sk://project/${sketchBook(id)}${page !== undefined ? `#${page}` : ""}`
    try {
        const { stdout } = await execa("sketchbook", [ command, "--json", ...(command === "open" ? [ "--no-open" ] : []), uri ],
            { cwd: Task.projectRoot(), env: { FORCE_COLOR: "0" }, timeout: SKETCH_MS })
        return JSON.parse(stdout) as unknown
    }
    catch (err: unknown) {
        const stderr = (err as { stderr?: unknown }).stderr
        const reason = typeof stderr === "string" && stderr.trim() !== "" ?
            stderr.trim().split("\n").pop()! : err instanceof Error ? err.message : String(err)
        throw new Error(`sketch: "sketchbook" failed: ${reason}`, { cause: err })
    }
}

/*  open the sketch of a task, optionally on one of its pages, resolving the URL of its editor  */
export const sketchOpen = async (log: Log, id: string, page?: number): Promise<string> => {
    const url = (await sketchbook("open", id, page) as { url?: { direct?: unknown } } | null)?.url?.direct
    if (typeof url !== "string" || !/^https?:\/\//.test(url))
        throw new Error("sketch: \"sketchbook\" failed: no editor URL reported")
    log.write("debug", `sketch: opened sketch of task "${id}" at ${url}`)
    return url
}

/*  the files "<n>[-<alias>].svg" of the pages of the book of a sketch below the project root (the
    layout the section "Book Storage Format" of the README of SketchBook documents, so neither its
    index nor the attachment files "<n>@.svg" of a page matter), in the order of the pages (none if
    the book is missing)  */
const sketchFiles = async (id: string): Promise<{ file: string, page: number, alias?: string }[]> => {
    const dir   = path.join(Task.projectRoot(), ".sketchbook", "books", sketchBook(id))
    const files = await fs.promises.readdir(dir).catch((err: NodeJS.ErrnoException) => {
        if (err.code === "ENOENT")
            return []
        throw err
    })
    return files.flatMap((file) => {
        const m = PAGE_RE.exec(file)
        return m !== null ? [ { file: path.join(dir, file), page: Number(m[1]), alias: m[2] } ] : []
    }).sort((a, b) => a.page - b.page)
}

/*  add an empty page to the sketch of a task, together with its attachment of the blank SVG
    (removed again by "sketchAttach" while the page stays blank), where a blank last page is
    reused instead (so unused new pages do not pile up), resolving the page  */
export const sketchCreate = async (log: Log, id: string): Promise<number> => {
    const last  = (await sketchFiles(id)).at(-1)
    const blank = last !== undefined && await fs.promises.readFile(last.file, "utf8") === SVG_BLANK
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
        for (const { file, page, alias } of await sketchFiles(id)) {
            const svg = await fs.promises.readFile(file, "utf8")
            if (svg === SVG_BLANK)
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
