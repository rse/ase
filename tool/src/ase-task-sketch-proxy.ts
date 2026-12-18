/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

/*  the reverse proxy of the sketch editor for the web board: a browser drops the session cookie
    ("SameSite=Strict") of a SketchBook service on another address (e.g. a LAN address) inside a
    frame of the web board, so the web board frames it through this proxy below the path
    "/sketchbook/<cap>/" of the service itself, where SketchBook resolves all its URLs relative
    to the page, so it sees the very requests it receives without the proxy  */

import * as crypto      from "node:crypto"
import * as http        from "node:http"
import * as https       from "node:https"
import type * as stream from "node:stream"

import type Log         from "./ase-lib-log.js"

/*  the path prefix of the proxy, the hop-by-hop headers (never passed on), and the capability in
    all proxied paths "/sketchbook/<cap>/..." (a random secret, valid while the service runs, as
    the requests of the frame cannot carry the token of the service)  */
export const SKETCH_PREFIX = "/sketchbook/"
const HOP = new Set([ "connection", "keep-alive", "proxy-authenticate", "proxy-authorization",
    "proxy-connection", "te", "trailer", "transfer-encoding", "upgrade" ])
const CAP = crypto.randomBytes(24).toString("hex")

/*  the base URL of the SketchBook service (once a sketch was opened)  */
let upstream: URL | null = null

/*  the outcome of checking a request: its target URL at the SketchBook service, or its refusal  */
type Checked = { to: URL } | { status: number, error: string }

/*  check a request (whose "Host" header the service already checked): its origin (a page of the
    service only, as a browser page may send requests, especially WebSocket handshakes, to any
    origin) and its capability, and map its path onto the SketchBook service (never onto another
    origin)  */
const check = (req: http.IncomingMessage): Checked => {
    const host = (req.headers.host ?? "").toLowerCase()
    if (req.headers.origin !== undefined && req.headers.origin.toLowerCase() !== `http://${host}`)
        return { status: 403, error: "invalid Origin header" }
    const m   = /^\/sketchbook\/([0-9a-f]+)\/(.*)$/s.exec(req.url ?? "")
    const cap = Buffer.from(m?.[1] ?? "", "utf8")
    if (m === null || cap.length !== CAP.length || !crypto.timingSafeEqual(cap, Buffer.from(CAP, "utf8")))
        return { status: 401, error: "missing or invalid capability of the sketch proxy" }
    if (upstream === null)
        return { status: 503, error: "no SketchBook service known yet" }
    const to = URL.parse(m[2], upstream)
    if (to === null || to.origin !== upstream.origin)
        return { status: 400, error: "invalid path" }
    return { to }
}

/*  the headers of a request to the SketchBook service: without the hop-by-hop ones, the
    credentials, and the foreign cookies, with its host, and with its origin for one of the
    service (as SketchBook accepts its own pages only)  */
const requestHeaders = (req: http.IncomingMessage, to: URL): http.OutgoingHttpHeaders => {
    const headers: http.OutgoingHttpHeaders = {}
    for (const [ name, value ] of Object.entries(req.headers))
        if (!HOP.has(name) && name !== "authorization" && name !== "cookie" && name !== "referer" && value !== undefined)
            headers[name] = value
    const cookies = (req.headers.cookie ?? "").split(/;\s*/).filter((pair) => pair.startsWith("sketchbook-"))
    if (cookies.length > 0)
        headers.cookie = cookies.join("; ")
    headers.host = to.host
    if (req.headers.origin !== undefined)
        headers.origin = to.origin
    return headers
}

/*  the headers of a response of the SketchBook service: without the hop-by-hop ones, framable
    by the pages of the service only, and with its redirects kept within the proxy  */
const responseHeaders = (res: http.IncomingMessage): http.OutgoingHttpHeaders => {
    const headers: http.OutgoingHttpHeaders = {}
    for (const [ name, value ] of Object.entries(res.headers))
        if (!HOP.has(name) && value !== undefined)
            headers[name] = value
    const csp = String(res.headers["content-security-policy"] ?? "").split(";").map((directive) => directive.trim())
        .filter((directive) => directive !== "" && !/^frame-ancestors\b/i.test(directive))
    headers["content-security-policy"] = [ ...csp, "frame-ancestors 'self'" ].join("; ")
    const location = res.headers.location !== undefined && upstream !== null ?
        URL.parse(res.headers.location, upstream) : null
    if (location !== null && upstream !== null && location.href.startsWith(upstream.href))
        headers.location = `${SKETCH_PREFIX}${CAP}/${location.href.slice(upstream.href.length)}`
    return headers
}

/*  send the request of a target to the SketchBook service  */
const send = (to: URL, options: http.RequestOptions): http.ClientRequest =>
    (to.protocol === "https:" ? https : http).request(to, options)

/*  pass a request below the path prefix on to the SketchBook service, streaming both bodies  */
export const sketchRequest = (log: Log, req: http.IncomingMessage, res: http.ServerResponse): void => {
    const checked = check(req)
    if ("error" in checked) {
        res.writeHead(checked.status, { "Content-Type": "application/json" }).end(JSON.stringify({ error: checked.error }))
        return
    }
    const out = send(checked.to, { method: req.method, headers: requestHeaders(req, checked.to) })
    out.on("response", (up) => {
        res.writeHead(up.statusCode ?? 502, responseHeaders(up))
        up.on("error", () => { res.destroy() })
        up.pipe(res)
    })
    out.on("error", (err) => {
        log.write("warning", `sketch: proxy: request to SketchBook service failed: ${err.message}`)
        if (!res.headersSent)
            res.writeHead(502, { "Content-Type": "application/json" })
                .end(JSON.stringify({ error: "SketchBook service not reachable" }))
        else
            res.destroy()
    })
    res.on("close", () => {
        if (!res.writableFinished)
            out.destroy()
    })
    req.pipe(out)
}

/*  refuse a WebSocket handshake on its raw socket  */
const refuse = (socket: stream.Duplex, status: number, error: string): void => {
    const body = JSON.stringify({ error })
    socket.end(`HTTP/1.1 ${status} ${http.STATUS_CODES[status] ?? "Error"}\r\n` +
        "Content-Type: application/json\r\n" +
        `Content-Length: ${Buffer.byteLength(body)}\r\n` +
        "Connection: close\r\n\r\n" + body)
}

/*  pass a WebSocket handshake below the path prefix on to the SketchBook service and, once it
    switched protocols, connect both sockets (without parsing any frames)  */
export const sketchUpgrade = (log: Log, req: http.IncomingMessage, socket: stream.Duplex, head: Buffer): void => {
    const checked = check(req)
    if ("error" in checked) {
        refuse(socket, checked.status, checked.error)
        return
    }
    const headers = { ...requestHeaders(req, checked.to), connection: "Upgrade", upgrade: req.headers.upgrade ?? "websocket" }
    const out     = send(checked.to, { method: "GET", headers })
    out.on("upgrade", (up, upSocket, upHead) => {
        upSocket.on("error", () => { upSocket.destroy() })
        upSocket.on("close", () => { socket.destroy() })
        socket.on("close", () => { upSocket.destroy() })
        const lines = [ `HTTP/1.1 101 ${up.statusMessage ?? "Switching Protocols"}` ]
        for (let i = 0; i < up.rawHeaders.length; i += 2)
            lines.push(`${up.rawHeaders[i]}: ${up.rawHeaders[i + 1]}`)
        socket.write(`${lines.join("\r\n")}\r\n\r\n`)
        if (upHead.length > 0)
            socket.write(upHead)
        if (head.length > 0)
            upSocket.write(head)
        upSocket.pipe(socket)
        socket.pipe(upSocket)
    })
    out.on("response", (up) => {
        up.resume()
        refuse(socket, up.statusCode ?? 502, "WebSocket refused by SketchBook service")
    })
    out.on("error", (err) => {
        log.write("warning", `sketch: proxy: WebSocket to SketchBook service failed: ${err.message}`)
        refuse(socket, 502, "SketchBook service not reachable")
    })
    out.end()
}

/*  map the editor URL of a SketchBook service onto the proxy, as a path of the service, with
    the query parameter "embed", which pins the editor to its book (without the dashboard)  */
export const sketchFrame = (editor: string): string => {
    const url  = new URL(editor)
    const hash = url.hash
    url.hash   = ""
    url.search = ""
    if (!url.pathname.endsWith("/"))
        url.pathname += "/"
    upstream   = url
    return `${SKETCH_PREFIX}${CAP}/?embed${hash}`
}

