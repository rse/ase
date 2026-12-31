/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

/*  the files of a task: arbitrary files attached to the task, one attachment of kind "file" per
    file (identified by the name in its type), whose content is stored verbatim if it is text the
    task plan format keeps unchanged, else as base64 (marked by the type parameter "encoding"), so
    the files work with every task store (free of any transport, as the boards reach them through
    the service), where a file does not depend on the plan, so it is never stale  */

import type Log                    from "./ase-lib-log.js"
import { Task }                    from "./ase-task.js"
import * as TaskFormat             from "./ase-task-format.js"
import type * as API               from "./ase-task-store-plugin-api.js"
import { attachmentTime, typeParam } from "./ase-task-request.js"

/*  the maximum raw size of a file, and the budget in bytes for the stored "Data" of all files of a
    task together (so a plan with its files and the pages of its sketch stays well below the
    maximum size of a plan, see "TaskFormat.PLAN_MAX", as every plan operation transports it)  */
export const FILE_MAX  = 4 * 1024 * 1024
export const FILES_MAX = 8 * 1024 * 1024

/*  the name of a file (no path separators, no leading "." or "-", at most 100 characters)  */
export const FILE_NAME_RE = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,99}$/

/*  a MIME type given for a file (a type/subtype with optional parameters), and the parameters
    of the type of a file attachment owned by the files themselves  */
const MIME_RE     = /^[A-Za-z0-9][A-Za-z0-9!#$&^_.+-]*\/[A-Za-z0-9][A-Za-z0-9!#$&^_.+-]*(?:\s*;\s*[A-Za-z0-9!#$&^_.+-]+=(?:[A-Za-z0-9!#$&^_.+-]+|"[^"\\]*"))*$/
const FILE_PARAMS = /\s*;\s*(?:kind|name|encoding)\s*=\s*(?:"(?:[^"\\]|\\.)*"|[^;\s]+)/gi

/*  the default MIME types of a text and of a binary file  */
const MIME_TEXT   = "text/plain; charset=utf-8"
const MIME_BINARY = "application/octet-stream"

/*  the failure of a file operation, carrying its HTTP status (400 for an invalid request, 404 for
    a missing task or file, 409 for an existing file, and 413 for a too large file)  */
export class FileError extends Error {
    constructor (readonly status: 400 | 404 | 409 | 413, message: string) {
        super(`file: ${message}`)
    }
}

/*  the information on a file, as listed  */
export type FileInfo = { name: string, type: string, size: number, desc: string, created: string, modified: string }

/*  the name of the file of an attachment type (null if it is no file attachment)  */
export const fileNameOf = (type: string): string | null => {
    const name = typeParam(type, "name")
    return typeParam(type, "kind") === "file" && FILE_NAME_RE.test(name) ? name : null
}

/*  whether an attachment is a file attachment  */
export const isFile = (att: API.TaskAttachment): boolean =>
    fileNameOf(att.Type ?? "") !== null

/*  the name a local file is stored under: its base name with every run of other characters
    replaced by "-", without a leading "." or "-", and cut to 100 characters (empty if unusable)  */
export const fileNameFor = (local: string): string => {
    const name = (local.split(/[\\/]/).pop() ?? "").replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^[.-]+/, "").slice(0, 100)
    return FILE_NAME_RE.test(name) ? name : ""
}

/*  the MIME type of the file of an attachment type (without the parameters of the files)  */
export const fileMime = (type: string): string =>
    type.replace(FILE_PARAMS, "").trim()

/*  the content of the file of an attachment type with its "Data"  */
export const fileContent = (type: string, data: string): Buffer =>
    typeParam(type, "encoding") === "base64" ?
        Buffer.from(data.replace(/\s+/g, ""), "base64") : Buffer.from(data, "utf8")

/*  the MIME type of a file for its preview: a file of a default type gets its type by the extension of
    its name, as neither the browsers nor the CLI know the type of every file  */
const typesByExt: [ RegExp, string ][] = [
    [ /\.md$/i, "text/markdown" ], [ /\.json$/i, "application/json" ],
    [ /\.ya?ml$/i, "application/yaml" ], [ /\.(?:diff|patch)$/i, "text/x-diff" ],
    [ /\.png$/i, "image/png" ], [ /\.jpe?g$/i, "image/jpeg" ], [ /\.gif$/i, "image/gif" ],
    [ /\.webp$/i, "image/webp" ], [ /\.svg$/i, "image/svg+xml" ]
]
export const fileTypeShown = (name: string, type: string): string =>
    /^(?:text\/plain|application\/octet-stream)\b/i.test(type) ? typesByExt.find(([ re ]) => re.test(name))?.[1] ?? type : type

/*  the information on the files among attachments (as listed by "Task.attachments"), in their order  */
export const filesOf = (atts: { type: string, desc: string, created?: string, modified?: string, data?: string }[]): FileInfo[] =>
    atts.flatMap((att) => {
        const name = fileNameOf(att.type)
        return name === null || att.data === undefined ? [] : [ {
            name,
            type:     fileMime(att.type),
            size:     fileContent(att.type, att.data).length,
            desc:     att.desc,
            created:  att.created  ?? "",
            modified: att.modified ?? ""
        } ]
    })

/*  the text of a content which the task plan format keeps unchanged: UTF-8 (with a leading byte
    order mark kept), without control characters except tab and newline (as e.g. a carriage return
    is dropped by the task store), and not the marker of an elided "Data" (else null)  */
const textOf = (content: Buffer): string | null => {
    let text: string
    try {
        text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(content)
    }
    catch (_err: unknown) {
        return null
    }
    return /[^\P{Cc}\t\n]/u.test(text) || TaskFormat.isElided(text) ? null : text
}

/*  the index of the attachment of a file in a task plan (-1 if none)  */
const fileIndex = (plan: API.TaskPlan, name: string): number =>
    plan.attachment.findLastIndex((att) => fileNameOf(att.Type ?? "") === name)

/*  validate the name of a file  */
const validateName = (name: string): void => {
    if (!FILE_NAME_RE.test(name))
        throw new FileError(400, `invalid file name "${name}" (expected: letters, digits, ".", "_", and "-", ` +
            "at most 100 characters, not starting with \".\" or \"-\")")
}

/*  list the files of a task; returns null if no task exists  */
export const fileList = (log: Log, id: string): Promise<FileInfo[] | null> =>
    Task.inspect(log, id, (plan) => filesOf(plan.attachment.map((att) => ({
        type: att.Type ?? "", desc: att.Desc ?? "", created: att.Created, modified: att.Modified, data: att.Data
    }))))

/*  read a file of a task, with its MIME type; returns null if no such file exists (or its content
    is missing, as its blob of the task store is lost), and throws if no task exists  */
export const fileRead = async (log: Log, id: string, name: string): Promise<{ type: string, content: Buffer } | null> => {
    validateName(name)
    const found = await Task.inspect(log, id, (plan) => ({ att: plan.attachment[fileIndex(plan, name)] }))
    if (found === null)
        throw new FileError(404, `no task "${id}"`)
    if (found.att === undefined || found.att.Data === undefined)
        return null
    const type = found.att.Type ?? ""
    return { type: fileMime(type), content: fileContent(type, found.att.Data) }
}

/*  write a file of a task, either adding it ("create", failing if it exists) or replacing it
    ("replace", failing if it does not exist, and keeping its "Created" key, its description unless
    given, where an empty one removes it, and its MIME type unless given, where a default one is
    determined anew), in a single conditional save, leaving the "Modified" key of the task alone,
    as a file does not depend on the plan; throws if no task exists or the file is refused  */
export const fileWrite = async (log: Log, id: string, name: string, content: Buffer,
    opts: { type?: string, desc?: string, mode: "create" | "replace" }): Promise<void> => {
    validateName(name)
    if (content.length > FILE_MAX)
        throw new FileError(413, `"${name}" has ${content.length} bytes, exceeding the maximum of ${FILE_MAX} bytes`)
    const mime = opts.type?.trim()
    if (mime !== undefined && (!MIME_RE.test(mime) || fileMime(mime) !== mime))
        throw new FileError(400, `invalid MIME type "${mime}" (expected: <type>/<subtype>[; <param>=<value>...], ` +
            "without the parameters \"kind\", \"name\", and \"encoding\")")
    const desc = opts.desc?.trim()
    if (desc !== undefined && /[\r\n]/.test(desc))
        throw new FileError(400, "description must be a single line")

    /*  store a text verbatim, else as base64 (wrapped like in MIME)  */
    const text = textOf(content)
    const data = text ?? (content.toString("base64").match(/.{1,76}/g) ?? []).map((line) => `${line}\n`).join("")
    const typeOf = (prev: string | null): string => {
        const base = mime ?? (prev !== null && prev !== MIME_TEXT && prev !== MIME_BINARY ? prev :
            text !== null ? MIME_TEXT : MIME_BINARY)
        return `${base}; kind="file"; name="${name}"` + (text === null ? "; encoding=\"base64\"" : "")
    }

    /*  refuse a file (re)computed on every attempt, without failing the update (which would retry it)  */
    const result = { failure: null as FileError | null }
    const exists = await Task.updateRetry(log, id, (plan) => {
        result.failure = null
        const i = fileIndex(plan, name)
        if (opts.mode === "create" && i >= 0)
            result.failure = new FileError(409, `file "${name}" already exists in task "${id}"`)
        else if (opts.mode === "replace" && i < 0)
            result.failure = new FileError(404, `no file "${name}" in task "${id}"`)
        if (result.failure !== null)
            return false
        const used = plan.attachment.reduce((n, att, k) =>
            n + (k !== i && isFile(att) ? Buffer.byteLength(att.Data ?? "") : 0), 0)
        if (used + Buffer.byteLength(data) > FILES_MAX) {
            result.failure = new FileError(413, `file "${name}" exceeds the budget of ${FILES_MAX} bytes for all ` +
                `files of task "${id}" (${used} bytes taken by the other files, ${Buffer.byteLength(data)} bytes needed)`)
            return false
        }
        const time = attachmentTime()
        const prev = i >= 0 ? plan.attachment[i] : null
        const keep = desc === undefined ? prev?.Desc : desc !== "" ? desc : undefined
        const att: API.TaskAttachment = { Type: typeOf(prev !== null ? fileMime(prev.Type ?? "") : null) }
        if (keep !== undefined)
            att.Desc = keep
        att.Created  = prev?.Created ?? time
        att.Modified = time
        att.Data     = data
        if (prev === null)
            plan.attachment.push(att)
        else
            plan.attachment[i] = att
        return true
    })
    if (!exists)
        throw new FileError(404, `no task "${id}"`)
    if (result.failure !== null)
        throw result.failure
}

/*  delete a file of a task in a single conditional save; returns false if no such file exists,
    and throws if no task exists  */
export const fileDelete = async (log: Log, id: string, name: string): Promise<boolean> => {
    validateName(name)
    let found = false
    const exists = await Task.updateRetry(log, id, (plan) => {
        const i = fileIndex(plan, name)
        found = i >= 0
        if (found)
            plan.attachment.splice(i, 1)
        return found
    })
    if (!exists)
        throw new FileError(404, `no task "${id}"`)
    return found
}

