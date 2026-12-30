/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import fs                       from "node:fs"
import net                      from "node:net"
import os                       from "node:os"
import path                     from "node:path"
import type { IncomingMessage } from "node:http"
import type { Duplex }          from "node:stream"

import { WebSocketServer }      from "ws"
import type { WebSocket }       from "ws"

/*  the microphone of the browser for the voice dictation of the chats on a machine without sound
    (like a container): the web board sends its audio (raw PCM, signed 16 bit little endian,
    16 kHz, mono) over a WebSocket, and Claude records it through "arecord", which is replaced in the
    $PATH of the chat by a program passing the audio from the Unix socket of this service through  */
export const micRemote = process.platform === "linux"
    && ![ "/dev/snd", "/mnt/wslg" ].some((dir) => fs.existsSync(dir))

/*  the limits: the size of a message of the browser, and the audio kept until Claude records (5 s)  */
const MESSAGE_MAX = 64 * 1024
const PENDING_MAX = 5 * 16000 * 2

/*  the replacement of "arecord": it answers the version, takes a recording into a file as the probe
    of the device (which Claude ends itself), and else writes the audio of its chat to its output  */
const recorder = (socket: string): string => `#!${process.execPath}
const net  = require("node:net")
const args = process.argv.slice(2)
if (args.includes("--version"))
    console.log("arecord: version 1.2.8 (ASE)")
else if (args.at(-1) !== "-")
    setTimeout(() => {}, 10 * 1000)
else {
    const socket = net.connect(${JSON.stringify(socket)}, () => {
        socket.write((process.env.ASE_CHAT_MICROPHONE ?? "") + "\\n")
    })
    socket.on("error", (err) => {
        console.error("arecord: " + err.message)
        process.exit(1)
    })
    process.stdout.on("error", () => { process.exit(0) })
    socket.pipe(process.stdout)
}
`

/*  the microphone of a chat: the browser sending the audio, the recorder taking it, and the audio
    sent before the recorder connected  */
type Line = { ws: WebSocket | null, recorder: net.Socket | null, pending: Buffer[], size: number }

const lines = new Map<string, Line>()
const lineOf = (key: string): Line => {
    let line = lines.get(key)
    if (line === undefined)
        lines.set(key, line = { ws: null, recorder: null, pending: [], size: 0 })
    return line
}
const tidy = (key: string, line: Line): void => {
    if (line.ws === null && line.recorder === null && lines.get(key) === line)
        lines.delete(key)
}

/*  connect the recorder of a chat, named by its first line: it gets the audio sent so far and from
    now on, and its end (as Claude stops recording) ends the sending of the browser, too  */
const connect = (socket: net.Socket): void => {
    let head = ""
    socket.on("error", () => { socket.destroy() })
    const onHead = (data: Buffer) => {
        head += data.toString("utf8")
        const end = head.indexOf("\n")
        if (end < 0) {
            if (head.length > 1024)
                socket.destroy()
            return
        }
        socket.off("data", onHead)
        socket.resume()
        const key  = head.slice(0, end)
        const line = lineOf(key)
        line.recorder?.destroy()
        line.recorder = socket
        for (const chunk of line.pending)
            socket.write(chunk)
        line.pending = []
        line.size    = 0
        socket.on("close", () => {
            if (line.recorder !== socket)
                return
            line.recorder = null
            line.ws?.close(1000)
            tidy(key, line)
        })
    }
    socket.on("data", onHead)
}

/*  the directory (of the own user only) with the socket and the recorder, created on first use  */
let dir: Promise<string> | null = null
const prepare = async (): Promise<string> => {
    const base   = await fs.promises.mkdtemp(path.join(os.tmpdir(), "ase-mic-"))
    const socket = path.join(base, "socket")
    await fs.promises.mkdir(path.join(base, "bin"))
    await fs.promises.writeFile(path.join(base, "bin", "arecord"), recorder(socket), { mode: 0o700 })
    const server = net.createServer(connect)
    await new Promise<void>((resolve, reject) => {
        server.once("error", reject)
        server.listen(socket, resolve)
    })
    server.unref()
    process.once("exit", () => { fs.rmSync(base, { recursive: true, force: true }) })
    return base
}

/*  the environment of the chat <key> recording from the microphone of the browser  */
export const micEnv = async (key: string, env: Record<string, string>): Promise<Record<string, string>> => {
    dir ??= prepare()
    const base = await dir.catch((err: unknown) => {
        dir = null
        throw err
    })
    return { ...env, PATH: `${path.join(base, "bin")}${path.delimiter}${env.PATH ?? ""}`, ASE_CHAT_MICROPHONE: key }
}

/*  the WebSocket path of the microphone of the chat <key>, and the key of such a path  */
export const micPath = (key: string): string => `/pty/${encodeURIComponent(key)}/microphone`
export const MIC_PATH_RE = /^\/pty\/([^/]+)\/microphone$/

/*  accept the audio of a browser for the chat <key>, where the latest browser wins (as only the one
    the user dictates in opens its microphone)  */
const wss = new WebSocketServer({ noServer: true, maxPayload: MESSAGE_MAX, perMessageDeflate: false })
export const micUpgrade = (req: IncomingMessage, socket: Duplex, head: Buffer, key: string): void => {
    wss.handleUpgrade(req, socket, head, (ws) => {
        const line = lineOf(key)
        line.ws?.close(4409, "taken over")
        line.ws      = ws
        line.pending = []
        line.size    = 0
        ws.on("message", (data: Buffer, binary: boolean) => {
            if (!binary || line.ws !== ws)
                return
            if (line.recorder !== null)
                line.recorder.write(data)
            else {
                line.pending.push(data)
                line.size += data.length
                while (line.size > PENDING_MAX)
                    line.size -= line.pending.shift()!.length
            }
        })
        ws.on("error", () => { ws.terminate() })
        ws.on("close", () => {
            if (line.ws !== ws)
                return
            line.ws = null
            tidy(key, line)
        })
    })
}
