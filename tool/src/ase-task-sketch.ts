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

/*  fold the id of a task into the name of its book "task-<id>", which allows lower-case letters,
    digits, "_", and "-" only, so task ids differing only in case resp. in characters outside
    [a-z0-9_-] share a sketch  */
const sketchBook = (id: string): string => {
    const book = `task-${id.toLowerCase().replace(/[^a-z0-9_-]/g, "-")}`
    if (book.length > BOOK_MAX)
        throw new Error(`sketch: task id "${id}" cannot name a sketch`)
    return book
}

/*  open the sketch of a task (its book "task-<id>" on the shelf of the project, which "sketchbook"
    keeps below ".sketchbook/" of the project root), resolving the URL of its editor  */
export const sketchOpen = async (log: Log, id: string): Promise<string> => {
    await which("sketchbook").catch(() => {
        throw new Error("sketch: requires \"sketchbook\", which was not found in $PATH " +
            "(install it with \"npm install -g @rse/sketchbook\")")
    })

    /*  outside of a Git working copy, a running "sketchbook" service falls back to its own project  */
    if (!fs.existsSync(path.join(Task.projectRoot(), ".git")))
        throw new Error("sketch: requires a Git working copy")

    const book = sketchBook(id)
    try {
        const { stdout } = await execa("sketchbook", [ "open", "--no-open", `sk://project/${book}` ],
            { cwd: Task.projectRoot(), env: { FORCE_COLOR: "0" }, timeout: SKETCH_MS })
        const url = /^SketchBook: URL ▶ (https?:\/\/\S+) /m.exec(stdout)?.[1]
        if (url === undefined)
            throw new Error("no editor URL reported")
        log.write("debug", `sketch: opened sketch of task "${id}" at ${url}`)
        return url
    }
    catch (err: unknown) {
        const stderr = (err as { stderr?: unknown }).stderr
        const reason = typeof stderr === "string" && stderr.trim() !== "" ?
            stderr.trim().split("\n").pop()! : err instanceof Error ? err.message : String(err)
        throw new Error(`sketch: "sketchbook" failed: ${reason}`, { cause: err })
    }
}

/*  the SVGs of the pages of a sketch by their attachment type, each with its description  */
type Pages = Map<string, { desc: string, svg: string }>

/*  read the pages of the book of a sketch below the project root, from its files
    "<n>[-<alias>].svg" (the layout the section "Book Storage Format" of the README of SketchBook
    documents, so neither its index nor the attachment files "<n>@.svg" of a page matter), in the
    order of the pages, leaving blank pages out, and pages beyond the budget (with a warning);
    returns null if the book is missing or has no drawn page, as a sketch may be drawn in another
    working copy, where this one just has the empty book its opening created  */
const sketchPages = async (log: Log, id: string): Promise<Pages | null> => {
    const dir   = path.join(Task.projectRoot(), ".sketchbook", "books", sketchBook(id))
    const pages = new Map() as Pages
    let   drawn = false
    let   rest  = SVG_MAX
    try {
        const files = await fs.promises.readdir(dir).catch((err: NodeJS.ErrnoException) => {
            if (err.code === "ENOENT")
                return null
            throw err
        })
        if (files === null)
            return null
        const found = files.flatMap((file) => {
            const m = PAGE_RE.exec(file)
            return m !== null ? [ { file, page: Number(m[1]), alias: m[2] } ] : []
        }).sort((a, b) => a.page - b.page)
        for (const { file, page, alias } of found) {
            const svg = await fs.promises.readFile(path.join(dir, file), "utf8")
            if (svg === SVG_BLANK)
                continue
            drawn = true
            if (Buffer.byteLength(svg) > rest)
                log.write("warning", `sketch: page ${page} of task "${id}" exceeds the budget of ` +
                    `${SVG_MAX} bytes for all pages (not attached)`)
            else {
                rest -= Buffer.byteLength(svg)
                pages.set(`image/svg+xml; kind="sketch"; page="${page}"`, { desc: alias ?? `page ${page}`, svg })
            }
        }
    }
    catch (err: unknown) {
        const reason = err instanceof Error ? err.message : String(err)
        throw new Error(`sketch: cannot read the sketch of task "${id}": ${reason}`, { cause: err })
    }
    return drawn ? pages : null
}

/*  attach the pages of the sketch of a task as SVG attachments (one per page, of the "Type" of its
    page and with its "Desc" being its alias resp. number) in a single save, leaving the "Modified"
    key of the task alone, as the pages do not depend on its plan: an attachment is replaced in
    place (keeping its "Created" key) once its SVG changed, and removed once its page is gone,
    blank, or beyond the budget, while the task is not written if nothing changed  */
export const sketchAttach = async (log: Log, id: string): Promise<void> => {
    const pages = await sketchPages(log, id)
    if (pages === null)
        return
    const exists = await Task.updateRetry(log, id, (plan) => {
        const time = attachmentTime()
        const kept = plan.attachment.filter((att) => !isSketchPage(att.Type ?? "") || pages.has(att.Type!))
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
