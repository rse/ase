/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

/*  Claude Code function hooks module ("mod", EARLY ACCESS):
    Thumbnail rendering, showing the images pasted into the prompt (referenced
    there by their "[Image #<n>]" tags) as a row of thumbnails in the band above
    the prompt, taken from the image cache of the session, rasterized by the MCP
    tool "ase_rasterize", and shown only where the terminal can show inline images
    (as probed by the image rendering), derived from the hooks of
    "claude-image-view" (MIT, Copyright (c) 2026 Jarrod Watts).  */

import type { Elements, RenderElement } from "claude-code"
import type { Engine, BandRender } from "./ase-mods-common"

/*  the interval of polling the prompt (as a pasting raises no edit), the
    decreasing largest pixel widths and heights tried for a thumbnail until its
    base64 PNG fits the byte budget (as tmux discards an escape sequence beyond
    its "input-buffer-size" of 1 MiB, leaving a blank box), the image formats of
    "ase_rasterize" (others are converted by "sips" on macOS first), the
    failed rasterizings of an image until it is given up, the number of kept
    thumbnails, the share of the terminal height taken by the thumbnails, and
    the delays of sending a drawn thumbnail again  */
const POLL     = 200
const PIXELS   = [ 640, 480, 320, 240, 160 ]
const BUDGET   = 512 * 1024
const FORMATS  = /\.(?:png|jpe?g|gif)$/i
const ATTEMPTS = 3
const KEEP     = 32
const BAND     = 0.25
const RESEND   = [ 250, 1000 ]

/*  the geometry of a tile: the rows of its picture, its largest and smallest
    columns, the height of a cell relative to its width, the size assumed for an
    image without one, the rows and columns taken by its border (carrying its
    label), and the gap between the tiles  */
const TILE_ROWS      = 6
const MAX_COLUMNS    = 32
const MIN_COLUMNS    = 4
const CELL_ASPECT    = 2
const FALLBACK       = { width: 16, height: 10 }
const CHROME_ROWS    = 2
const CHROME_COLUMNS = 2
const GAP            = 0

/*  a rasterized thumbnail: its PNG (base64) and its pixel size  */
type Thumb = { png: string, width: number, height: number }

/*  a tile of a pasted image: its number, and its thumbnail, or "null" if it
    cannot be shown, resp. "undefined" while it is still searched  */
type Tile = { n: number, thumb: Thumb | null | undefined }

/*  the cell box of a picture  */
type Cells = { columns: number, rows: number }

/*  fit a picture into a cell box of the given rows, keeping its aspect ratio  */
const fitCells = (size: { width: number, height: number } | null, tileRows: number): Cells => {
    const { width, height } = size ?? FALLBACK
    let rows    = tileRows
    let columns = Math.round(rows * CELL_ASPECT * width / height)
    if (columns > MAX_COLUMNS) {
        columns = MAX_COLUMNS
        rows    = Math.max(1, Math.round(MAX_COLUMNS * height / (CELL_ASPECT * width)))
    }
    return { columns: Math.max(MIN_COLUMNS, columns), rows: Math.min(rows, tileRows) }
}

/*  the label of a tile in its bottom border  */
const tag = (n: number): string => `[ #${n} ]`

/*  the inner columns of a tile: its picture, widened to its label  */
const inner = (cells: Cells, label: string): number => Math.max(cells.columns, label.length)

/*  the columns of a row of tiles, plus the "+<n>" label of the hidden ones  */
const rowWidth = (cells: Cells[], labels: string[], hidden: number): number => {
    const tiles = cells.reduce((sum, c, i) => sum + inner(c, labels[i]!) + CHROME_COLUMNS, 0) +
        GAP * Math.max(0, cells.length - 1)
    return hidden > 0 ? tiles + GAP + `+${hidden}`.length : tiles
}

/*  fit a row of tiles into the given rows and columns: the tallest tiles fitting
    entirely, else the leading one-row tiles fitting besides the "+<n>" label of
    the hidden ones, resp. none if not even a single tile fits  */
const fitRow = (sizes: ({ width: number, height: number } | null)[], labels: string[],
    maxRows: number, columns: number): Cells[] => {
    if (maxRows < CHROME_ROWS + 1)
        return []
    for (let tileRows = Math.min(TILE_ROWS, maxRows - CHROME_ROWS); tileRows > 1; tileRows--) {
        const cells = sizes.map((size) => fitCells(size, tileRows))
        if (rowWidth(cells, labels, 0) <= columns)
            return cells
    }
    const cells = sizes.map((size) => fitCells(size, 1))
    let count = cells.length
    while (count > 0 && rowWidth(cells.slice(0, count), labels, cells.length - count) > columns)
        count--
    return cells.slice(0, count)
}

/*  the thumbnail rendering: its state and its operations  */
export const modRenderThumbnail = () => {
    /*  the image cache directory of the session (found by its id), the root of
        the temporary directories of Claude Code, the image numbers of the shown
        tiles (or "undefined" while one is still searched), the signature of the
        shown tiles, the shown tiles, the thumbnails and failed rasterizings by
        image file, the cell boxes of the thumbnails sent again by image number,
        and whether a polling is still running  */
    let folder: { session: string, path: string } | undefined
    let root:   string | undefined
    let key:    string | undefined = ""
    let drawn   = ""
    let tiles:  Tile[] = []
    const thumbs   = new Map<string, Thumb | null>()
    const failures = new Map<string, number>()
    const resent   = new Map<number, string>()
    let busy = false

    /*  locate the image cache "<tmp>/claude-<uid>/<project>/<session>/images" of
        the session (by its id, as the project directory is named after a
        working directory which may have moved meanwhile)  */
    const locate = async (engine: Pick<Engine, "session" | "entries" | "exists" | "run" | "tmpdir">):
        Promise<string | undefined> => {
        const session = await engine.session()
        if (folder?.session === session)
            return folder.path
        if (root === undefined) {
            const base = (await engine.tmpdir() ?? "/tmp").replace(/\/+$/, "")
            const uid  = (await engine.run([ "id", "-u" ])).stdout.trim()
            root = `${base}/claude-${uid}`
        }
        for (const entry of await engine.entries(root).catch(() => [])) {
            const path = `${root}/${entry.name}/${session}/images`
            if (entry.kind === "dir" && await engine.exists(path)) {
                folder = { session, path }
                return path
            }
        }
        return undefined
    }

    /*  rasterize the thumbnail of the pasted image of the given number (once per
        image file, converting another format into a PNG image by "sips" first),
        resp. "undefined" while its file is still missing or its rasterizing
        failed less often than allowed (as the file may still be written)  */
    const thumbnail = async (dir: string, n: number,
        engine: Pick<Engine, "entries" | "exists" | "run" | "rasterize" | "bytes">): Promise<Thumb | null | undefined> => {
        const entry = (await engine.entries(dir).catch(() => []))
            .find((entry) => entry.kind === "file" && entry.name.startsWith(`${n}.`))
        if (entry === undefined)
            return undefined
        const file = `${dir}/${entry.name}`
        if (thumbs.has(file))
            return thumbs.get(file)
        const settle = (thumb: Thumb | null) => {
            thumbs.delete(file)
            thumbs.set(file, thumb)
            for (const old of thumbs.keys()) {
                if (thumbs.size <= KEEP)
                    break
                thumbs.delete(old)
            }
            return thumb
        }
        let source = file
        if (!FORMATS.test(entry.name)) {
            source = `${dir.replace(/\/images$/, "")}/ase-thumbnail-${n}.png`
            if (!await engine.exists(source)) {
                const { exitCode } = await engine.run([ "sips", "-s", "format", "png", file, "--out", source ])
                    .catch(() => ({ exitCode: 1 }))
                if (exitCode !== 0)
                    return settle(null)
            }
        }
        const thumb = await (async (): Promise<Thumb | null> => {
            for (const [ i, maximum ] of PIXELS.entries()) {
                const result = await engine.rasterize({ file: source, scale: 1, maximum, output: "file" })
                const m = result.isError ? null : result.content.map((block) => block.text ?? "")
                    .map((text) => /^\[PNG: (.+), (\d+)x(\d+)\]$/.exec(text)).find((m) => m !== null) ?? null
                if (m === null)
                    return null
                const png = await engine.bytes(m[1]!)
                if (png.length <= BUDGET || i === PIXELS.length - 1)
                    return { png, width: Number(m[2]), height: Number(m[3]) }
            }
            return null
        })().catch(() => null)
        if (thumb !== null)
            return settle(thumb)
        const count = (failures.get(file) ?? 0) + 1
        failures.set(file, count)
        return count >= ATTEMPTS ? settle(null) : undefined
    }

    /*  poll the prompt for its image tags and determine their tiles, until all
        are known (redrawing the band only if the tiles changed)  */
    const poll = async (engine: Pick<Engine, "prompt" | "invalidate" | "session" | "entries" |
        "exists" | "run" | "tmpdir" | "rasterize" | "bytes">): Promise<void> => {
        if (busy)
            return
        busy = true
        try {
            const text    = (await engine.prompt()).text
            const numbers = [ ...new Set([ ...text.matchAll(/\[Image #(\d+)\]/g) ].map((m) => Number(m[1]))) ]
            const id      = numbers.join(",")
            if (id === key)
                return
            const dir  = numbers.length > 0 ? await locate(engine) : undefined
            const list: Tile[] = []
            for (const n of numbers)
                list.push({ n, thumb: dir !== undefined ? await thumbnail(dir, n, engine) : undefined })
            key = list.every((tile) => tile.thumb !== undefined) ? id : undefined
            const signature = list.map((tile) =>
                `${tile.n}:${tile.thumb === undefined ? "?" : tile.thumb === null ? "-" : "+"}`).join(",")
            tiles = list
            if (signature !== drawn) {
                drawn = signature
                engine.invalidate()
            }
        }
        finally {
            busy = false
        }
    }

    /*  start polling the prompt  */
    const start = (engine: Pick<Engine, "every" | "prompt" | "invalidate" | "session" | "entries" |
        "exists" | "run" | "tmpdir" | "rasterize" | "bytes">): void => {
        engine.every(POLL, () => {
            poll(engine).catch(() => {
                /*  ignore a prompt or image cache which is not accessible  */
            })
        })
    }

    /*  drop the tiles once the prompt is submitted  */
    const reset = (): void => {
        key   = ""
        drawn = ""
        tiles = []
        resent.clear()
    }

    /*  draw the row of tiles, each a self-drawn, dimmed rounded frame around its
        thumbnail (resp. a notice), with its image number centered in its bottom
        edge (as the border of a Box paints over any child placed onto it),
        followed by the "+<n>" label of the tiles not fitting, above the given
        drawing of the band (terminal only)  */
    const render = (e: BandRender, ui: Elements["terminal"], below: RenderElement,
        engine: Pick<Engine, "sleep" | "blit">): RenderElement => {
        if (tiles.length === 0 || e.props.hasSurvey)
            return below
        const height = Math.min(e.props.maxRows, Math.floor((e.viewport?.rows ?? e.props.maxRows) * BAND))
        const labels = tiles.map((tile) => tag(tile.n))
        const cells  = fitRow(tiles.map((tile) => tile.thumb ?? null), labels, height, e.props.bodyColumns)
        if (cells.length === 0)
            return below
        const hidden = tiles.length - cells.length

        /*  send each drawn thumbnail again shortly after its first drawing in a
            cell box (while still drawn), as the terminal sporadically misses its
            transmission and then shows a blank box, while a blit always sends  */
        const requestId = e.requestId
        tiles.slice(0, cells.length).forEach((tile, i) => {
            const { columns, rows } = cells[i]!
            const thumb = tile.thumb
            if (!thumb || resent.get(tile.n) === `${columns}x${rows}`)
                return
            resent.set(tile.n, `${columns}x${rows}`)
            const resend = async () => {
                for (const ms of RESEND) {
                    await engine.sleep(ms)
                    if (resent.get(tile.n) !== `${columns}x${rows}` ||
                        !tiles.some((other) => other.thumb === thumb))
                        break
                    await engine.blit({ requestId, key: `thumb-${tile.n}`, source: { png: thumb.png }, columns, rows })
                }
            }
            resend().catch(() => {
                /*  ignore a failed sending, as the thumbnail is drawn already  */
            })
        })
        const { Box, Text, Image } = ui
        return Box({ flexDirection: "column", children: [
            Box({ flexDirection: "row", columnGap: GAP, children: [
                ...tiles.slice(0, cells.length).map((tile, i) => {
                    const { columns, rows } = cells[i]!
                    const label = labels[i]!
                    const width = inner(cells[i]!, label)
                    const left  = Math.floor((width - label.length) / 2)
                    const side  = () => Text({ dimColor: true, children: Array(rows).fill("│").join("\n") })
                    return Box({ key: `tile-${tile.n}`, flexDirection: "column", flexShrink: 0,
                        width: width + CHROME_COLUMNS, children: [
                            Text({ dimColor: true, wrap: "truncate", children: `╭${"─".repeat(width)}╮` }),
                            Box({ flexDirection: "row", children: [
                                side(),
                                Box({ width, height: rows, flexShrink: 0, flexDirection: "column",
                                    alignItems: "center", children: [
                                        tile.thumb ?
                                            Image({ key: `thumb-${tile.n}`, source: { png: tile.thumb.png },
                                                columns, rows, alt: `[Image #${tile.n}]` }) :
                                            Box({ width: columns, height: rows, alignItems: "center",
                                                justifyContent: "center", children: Text({ dimColor: true,
                                                    wrap: "truncate",
                                                    children: tile.thumb === null ? "no preview" : "loading" }) })
                                    ] }),
                                side()
                            ] }),
                            Text({ dimColor: true, wrap: "truncate", children:
                                `╰${"─".repeat(left)}${label}${"─".repeat(width - left - label.length)}╯` })
                        ] })
                }),
                ...(hidden > 0 ? [ Text({ dimColor: true, children: `+${hidden}` }) ] : [])
            ] }),
            below
        ] })
    }

    return { start, reset, render }
}

