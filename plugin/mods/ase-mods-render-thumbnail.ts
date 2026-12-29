/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

/*  Claude Code function hooks module ("mod", EARLY ACCESS):
    Thumbnail rendering, showing the images pasted into the prompt (referenced
    there by their "[Image #<n>]" tags) as a row of thumbnails in the band above
    the prompt, the one at the cursor resp. under the pointer twice as large,
    taken from the image cache of the session, rasterized by the MCP tool
    "ase_rasterize", and shown only where the terminal can show inline images
    (as probed by the image rendering), derived from the hooks of
    "claude-image-view" (MIT, Copyright (c) 2026 Jarrod Watts).  */

import type { Elements, RenderElement } from "claude-code"
import { type Engine, type BandRender, aspect } from "./ase-mods-common"

/*  the interval of polling the prompt (as a fallback only, as its edits and
    changes poll it at once, but an image paste might raise neither), the
    duration and interval of the faster polling after an edit or a change, the
    decreasing largest pixel widths and heights of the variants of a thumbnail,
    the one of them rasterized first (to show a thumbnail early), the byte
    budget of a base64 PNG variant (as tmux discards an escape sequence beyond
    its "input-buffer-size" of 1 MiB, leaving a blank box), the decoded bytes of
    all drawn pictures together (as Claude Code draws all pictures of a band
    blank beyond 2 MiB), the image formats of "ase_rasterize" (others are
    converted by "sips" on macOS first), the failed rasterizings of an image
    until it is given up, the number of kept thumbnails, the share of the
    terminal height taken by the thumbnails resp. by an enlarged one, the
    enlargement factor, the delays of sending a drawn thumbnail again, and the
    interval of sending the drawn ones again in turn  */
const POLL     = 1000
const BURST    = 2000
const RAPID    = 150
const PIXELS   = [ 640, 480, 320, 240, 160 ]
const QUICK    = 320
const BUDGET   = 512 * 1024
const TOTAL    = 1792 * 1024
const FORMATS  = /\.(?:png|jpe?g|gif)$/i
const ATTEMPTS = 3
const KEEP     = 32
const BAND     = 0.25
const BAND_BIG = 0.5
const ZOOM     = 2
const RESEND   = [ 250, 1000, 3000 ]
const REFRESH  = 2000

/*  the geometry of a tile: the rows of its picture, its largest and smallest
    columns, the size assumed for an image without one, the rows and columns
    taken by its border (carrying its label), and the gap between the tiles  */
const TILE_ROWS      = 6
const MAX_COLUMNS    = 32
const MIN_COLUMNS    = 4
const FALLBACK       = { width: 16, height: 10 }
const CHROME_ROWS    = 2
const CHROME_COLUMNS = 2
const GAP            = 0

/*  a rasterized thumbnail: its pixel size and its variants of decreasing
    resolution, each a PNG (base64) and its decoded bytes  */
type Variant = { png: string, bytes: number }
type Thumb   = { width: number, height: number, variants: Variant[] }

/*  a rasterized variant: its pixel size and its PNG (base64)  */
type Raster  = { width: number, height: number, png: string }

/*  assemble a thumbnail out of its rasterized variants of decreasing
    resolution (skipping the failed ones), keeping the variants within the
    byte budget, resp. the smallest one, even beyond it, if none is within  */
const assemble = (rasters: (Raster | null)[]): Thumb | null => {
    const done = rasters.filter((raster): raster is Raster => raster !== null)
    if (done.length === 0)
        return null
    const variants: Variant[] = []
    for (const { png } of done)
        if (png.length <= BUDGET && variants.at(-1)?.png !== png)
            variants.push({ png, bytes: Math.floor(png.length * 3 / 4) })
    if (variants.length === 0)
        variants.push({ png: done.at(-1)!.png, bytes: Math.floor(done.at(-1)!.png.length * 3 / 4) })
    return { width: done[0]!.width, height: done[0]!.height, variants }
}

/*  a tile of a pasted image: its number, and its thumbnail, or "null" if it
    cannot be shown, resp. "undefined" while it is still searched  */
type Tile = { n: number, thumb: Thumb | null | undefined }

/*  the cell box of a picture  */
type Cells = { columns: number, rows: number }

/*  fit a picture into a cell box of the given rows and largest columns,
    keeping its aspect ratio for cells of the given height relative to their width  */
const fitCells = (size: { width: number, height: number } | null, tileRows: number, aspect: number,
    maxColumns = MAX_COLUMNS): Cells => {
    const { width, height } = size ?? FALLBACK
    let rows    = tileRows
    let columns = Math.round(rows * aspect * width / height)
    if (columns > maxColumns) {
        columns = maxColumns
        rows    = Math.max(1, Math.round(maxColumns * height / (aspect * width)))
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
    entirely, else the leading one-row tiles fitting beside the "+<n>" label of
    the hidden ones, resp. none if not even a single tile fits, where the tile of
    the given index is enlarged, as far as the given rows of an enlarged one allow  */
const fitRow = (sizes: ({ width: number, height: number } | null)[], labels: string[], big: number,
    maxRows: number, bigRows: number, columns: number, aspect: number): Cells[] => {
    if (maxRows < CHROME_ROWS + 1)
        return []
    const fits = (tileRows: number) => sizes.map((size, i) => i === big ?
        fitCells(size, Math.max(tileRows, Math.min(ZOOM * tileRows, bigRows - CHROME_ROWS)), aspect, ZOOM * MAX_COLUMNS) :
        fitCells(size, tileRows, aspect))
    for (let tileRows = Math.min(TILE_ROWS, maxRows - CHROME_ROWS); tileRows > 1; tileRows--) {
        const cells = fits(tileRows)
        if (rowWidth(cells, labels, 0) <= columns)
            return cells
    }
    const cells = fits(1)
    let count = cells.length
    while (count > 0 && rowWidth(cells.slice(0, count), labels, cells.length - count) > columns)
        count--
    return cells.slice(0, count)
}

/*  the thumbnail rendering: its state and its operations  */
export const modRenderThumbnail = () => {
    /*  the image cache directory of the session (found by its id), the roots of
        the temporary directories of Claude Code, the image numbers of the shown
        tiles (or "undefined" while one is still searched or refined), the shown
        tiles, the thumbnails, failed rasterizings, and running rasterizings by
        image file, the cell boxes of the pictures sent again by element key,
        the image number at the cursor, whether a polling is still running resp.
        is requested again, the end of the faster polling, and the last drawn
        pictures with the index of the one sent again next  */
    let folder: { session: string, path: string } | undefined
    let roots:  string[] | undefined
    let polled: string | undefined = ""
    let tiles:  Tile[] = []
    let active: number | undefined
    const thumbs   = new Map<string, Thumb | null>()
    const failures = new Map<string, number>()
    const running  = new Set<string>()
    const resent   = new Map<string, string>()
    let busy  = false
    let again = false
    let until = 0
    let mounted: { requestId: string, key: string, thumb: Thumb, png: string, box: Cells }[] = []
    let turn = 0

    /*  locate the image cache "<tmp>/claude-<uid>/<project>/<session>/images" of
        the session (by its id, as the project directory is named after a
        working directory which may have moved meanwhile)  */
    const locate = async (engine: Pick<Engine, "session" | "entries" | "exists" | "run" | "tmpdirs">):
        Promise<string | undefined> => {
        const session = await engine.session()
        if (folder?.session === session)
            return folder.path
        if (roots === undefined) {
            const uid = (await engine.run([ "id", "-u" ])).stdout.trim()
            roots = (await engine.tmpdirs()).map((base) => `${base.replace(/\/+$/, "")}/claude-${uid}`)
        }
        for (const root of roots) {
            for (const entry of await engine.entries(root).catch(() => [])) {
                const path = `${root}/${entry.name}/${session}/images`
                if (entry.kind === "dir" && await engine.exists(path)) {
                    folder = { session, path }
                    return path
                }
            }
        }
        return undefined
    }

    /*  rasterize a variant of an image of the given largest pixel width and
        height, resp. "null" if it failed (as the file may still be written)  */
    const raster = async (source: string, maximum: number,
        engine: Pick<Engine, "rasterize" | "bytes">): Promise<Raster | null> => {
        const result = await engine.rasterize({ file: source, scale: 1, maximum, output: "file" })
        const m = result.isError ? null : result.content.map((block) => block.text ?? "")
            .map((text) => /^\[PNG: (.+), (\d+)x(\d+)\]$/.exec(text)).find((m) => m !== null) ?? null
        if (m === null)
            return null
        return { width: Number(m[2]), height: Number(m[3]), png: await engine.bytes(m[1]!) }
    }

    /*  rasterize the thumbnail of the pasted image of the given number in the
        background (once per image file, converting another format into a PNG
        image by "sips" first): first its quick variant, to show it early, then
        all other variants in parallel, polling the prompt again after both,
        where a failed quick variant is retried by a later polling, until it
        failed as often as allowed  */
    const prepare = (dir: string, n: number, name: string,
        engine: Pick<Engine, "exists" | "run" | "rasterize" | "bytes">): void => {
        const file = `${dir}/${name}`
        if (running.has(file))
            return
        running.add(file)
        const settle = (thumb: Thumb | null) => {
            thumbs.delete(file)
            thumbs.set(file, thumb)
            for (const old of thumbs.keys()) {
                if (thumbs.size <= KEEP)
                    break
                thumbs.delete(old)
            }
            polled = undefined
            poke()
        }
        const fail = () => {
            const count = (failures.get(file) ?? 0) + 1
            failures.set(file, count)
            if (count >= ATTEMPTS)
                settle(null)
        }
        const work = async () => {
            let source = file
            if (!FORMATS.test(name)) {
                source = `${dir.replace(/\/images$/, "")}/ase-thumbnail-${n}.png`
                if (!await engine.exists(source)) {
                    const { exitCode } = await engine.run([ "sips", "-s", "format", "png", file, "--out", source ])
                        .catch(() => ({ exitCode: 1 }))
                    if (exitCode !== 0) {
                        settle(null)
                        return
                    }
                }
            }
            const quick = await raster(source, QUICK, engine).catch(() => null)
            if (quick === null) {
                fail()
                return
            }
            settle(assemble([ quick ]))
            settle(assemble(await Promise.all(PIXELS.map((maximum) => maximum === QUICK ?
                quick : raster(source, maximum, engine).catch(() => null)))))
        }
        work().catch(() => {
            fail()
        }).finally(() => {
            running.delete(file)
        })
    }

    /*  poll the prompt for its image tags and the one at its cursor (inside, else
        directly after it), show their tiles at once (still loading ones included),
        and start rasterizing their missing thumbnails, until all are known
        (redrawing the band only if the tiles or the tag at the cursor changed),
        where a polling requested while one is running is done right after it  */
    const poll = async (engine: Pick<Engine, "prompt" | "invalidate" | "session" | "entries" |
        "exists" | "run" | "tmpdirs" | "rasterize" | "bytes">): Promise<void> => {
        if (busy) {
            again = true
            return
        }
        busy = true
        try {
            const { text, cursor } = await engine.prompt()
            const tags    = [ ...text.matchAll(/\[Image #(\d+)\]/g) ]
            const at      = tags.find((m) => cursor >= m.index && cursor < m.index + m[0].length)
                ?? tags.find((m) => cursor === m.index + m[0].length)
            const current = at !== undefined ? Number(at[1]) : undefined
            if (current !== active) {
                active = current
                engine.invalidate()
            }
            const numbers = [ ...new Set(tags.map((m) => Number(m[1]))) ]
            const id      = numbers.join(",")
            if (id === polled)
                return
            const dir     = numbers.length > 0 ? await locate(engine) : undefined
            const entries = dir !== undefined ? await engine.entries(dir).catch(() => []) : []
            const list: Tile[] = numbers.map((n) => {
                /*  the image is written under a temporary name (with a further suffix) first  */
                const entry = entries.find((entry) => entry.kind === "file" && /^\d+\.\w+$/.test(entry.name)
                    && entry.name.startsWith(`${n}.`))
                if (dir === undefined || entry === undefined)
                    return { n, thumb: undefined }
                const file = `${dir}/${entry.name}`
                if (!thumbs.has(file))
                    prepare(dir, n, entry.name, engine)
                return { n, thumb: thumbs.get(file) }
            })
            polled = list.every((tile) => tile.thumb !== undefined) ? id : undefined
            const changed = list.length !== tiles.length
                || list.some((tile, i) => tile.n !== tiles[i]!.n || tile.thumb !== tiles[i]!.thumb)
            tiles = list
            if (changed)
                engine.invalidate()
        }
        finally {
            busy = false
            if (again) {
                again = false
                await poll(engine)
            }
        }
    }

    /*  send the drawn pictures again in turn, one per interval, as tmux silently
        discards an image transmission while its output is backlogged or a redraw
        is pending, which leaves a blank box at any later time  */
    const refresh = async (engine: Pick<Engine, "blit">): Promise<void> => {
        if (mounted.length === 0)
            return
        turn %= mounted.length
        const { requestId, key, png, box } = mounted[turn++]!
        await engine.blit({ requestId, key, source: { png }, ...box })
    }

    /*  poll the prompt at once (once started), on an edit or a change of it
        resp. a rasterized thumbnail  */
    let poller: (() => void) | undefined
    const poke = (): void => {
        poller?.()
    }

    /*  poll the prompt at once and faster for a while (once started), on an edit
        or a change of it, as an image paste might land in it only shortly after  */
    let rapid: (() => void) | undefined
    const nudge = (): void => {
        poke()
        rapid?.()
    }

    /*  start polling the prompt and sending the drawn pictures again in turn  */
    const start = (engine: Pick<Engine, "every" | "sleep" | "prompt" | "invalidate" | "session" | "entries" |
        "exists" | "run" | "tmpdirs" | "rasterize" | "bytes" | "blit">): void => {
        poller = () => {
            poll(engine).catch(() => {
                /*  ignore a prompt or image cache which is not accessible  */
            })
        }
        let polling = false
        rapid = () => {
            until = Date.now() + BURST
            if (polling)
                return
            polling = true
            const loop = async () => {
                while (Date.now() < until) {
                    await engine.sleep(RAPID)
                    poke()
                }
            }
            loop().catch(() => {
                /*  ignore a failed waiting, as the regular polling continues  */
            }).finally(() => {
                polling = false
            })
        }
        engine.every(POLL, poller)
        engine.every(REFRESH, () => {
            refresh(engine).catch(() => {
                /*  ignore a failed sending, as the picture is drawn already  */
            })
        })
    }

    /*  drop the tiles once the prompt is submitted  */
    const reset = (): void => {
        polled  = ""
        tiles   = []
        active  = undefined
        mounted = []
        resent.clear()
    }

    /*  draw the row of tiles, each a self-drawn, dimmed rounded frame around its
        thumbnail (resp. a notice), with its image number centered in its bottom
        edge (as the border of a Box paints over any child placed onto it),
        followed by the "+<n>" label of the tiles not fitting, above the given
        drawing of the band (terminal only), where the tile at the cursor is laid
        out enlarged, and every other one reveals an enlarged copy over itself
        while hovered (as a hover can only reveal, but never re-layout)  */
    const render = (e: BandRender, ui: Elements["terminal"], below: RenderElement,
        engine: Pick<Engine, "sleep" | "blit" | "cell">): RenderElement => {
        mounted = []
        if (tiles.length === 0 || e.props.hasSurvey)
            return below
        const screen  = e.viewport?.rows ?? e.props.maxRows
        const height  = Math.min(e.props.maxRows, Math.floor(screen * BAND))
        const bigRows = Math.max(height, Math.min(e.props.maxRows, Math.floor(screen * BAND_BIG)))
        const labels  = tiles.map((tile) => tag(tile.n))
        const big     = tiles.findIndex((tile) => tile.n === active && !!tile.thumb)
        const cell    = engine.cell()
        const cells   = fitRow(tiles.map((tile) => tile.thumb ?? null), labels, big,
            height, bigRows, e.props.bodyColumns, aspect(cell))
        if (cells.length === 0)
            return below
        const hidden  = tiles.length - cells.length
        const { Box, Text, Image } = ui

        /*  lay out the tiles, each with the cell box of its enlarged copy, as far as
            the rows of an enlarged one and the columns right of it allow, and the
            thumbnail of this copy (if it is revealed on hovering)  */
        let offset = 0
        const layout = tiles.slice(0, cells.length).map((tile, i) => {
            const box   = cells[i]!
            const label = labels[i]!
            const width = inner(box, label)
            const x     = offset
            offset += width + CHROME_COLUMNS + GAP
            const scale = Math.min(ZOOM, (bigRows - CHROME_ROWS) / box.rows,
                (e.props.bodyColumns - x - CHROME_COLUMNS) / Math.max(box.columns, label.length))
            const zoom  = { columns: Math.floor(box.columns * scale), rows: Math.floor(box.rows * scale) }
            const thumb = i !== big && zoom.rows > box.rows ? tile.thumb : undefined
            return { tile, box, label, width, zoom, thumb }
        })

        /*  share the decoded bytes of all pictures evenly among them (including
            the never revealed ones, as they are drawn, too)  */
        const count = layout.reduce((sum, l) => sum + (l.tile.thumb ? 1 : 0) + (l.thumb ? 1 : 0), 0)
        const share = Math.floor(TOTAL / Math.max(1, count))

        /*  draw a keyed picture in its largest variant fitting its share,
            remembering it for sending it again  */
        const pictures: { key: string, thumb: Thumb, png: string, box: Cells }[] = []
        const picture = (key: string, thumb: Thumb, box: Cells, n: number): RenderElement => {
            const { png } = thumb.variants.find((variant) => variant.bytes <= share) ?? thumb.variants.at(-1)!
            pictures.push({ key, thumb, png, box })
            return Image({ key, source: { png }, columns: box.columns, rows: box.rows,
                alt: `[Image #${n}]` })
        }

        /*  draw the frame of a tile around its picture  */
        const frame = (label: string, width: number, box: Cells, picture: RenderElement): RenderElement[] => {
            const left = Math.floor((width - label.length) / 2)
            const side = () => Text({ dimColor: true, children: Array(box.rows).fill("│").join("\n") })
            return [
                Text({ dimColor: true, wrap: "truncate", children: `╭${"─".repeat(width)}╮` }),
                Box({ flexDirection: "row", children: [
                    side(),
                    Box({ width, height: box.rows, flexShrink: 0, flexDirection: "column",
                        alignItems: "center", children: [ picture ] }),
                    side()
                ] }),
                Text({ dimColor: true, wrap: "truncate", children:
                    `╰${"─".repeat(left)}${label}${"─".repeat(width - left - label.length)}╯` })
            ]
        }

        /*  draw the tiles, each hovered one (but the enlarged one) growing upward by
            a revealed spacer (so the band grows upward and the tile stays under the
            pointer), pushing the tiles right of it aside by another revealed spacer
            (so they stay reachable by the pointer), and revealing an enlarged copy
            over both spacers and itself, where the spacers and the copy are always
            drawn (just never revealed), as a changed sequence of the children would
            remount the pictures, which the terminal then sporadically misses  */
        const drawn = layout.flatMap(({ tile, box, label, width, zoom, thumb }) => {
            const scope = `ase-thumb-${tile.n}`
            const aside = inner(zoom, label) - width
            const grow  = thumb ? { hover: { scope, display: "flex" as const } } : {}
            return [ Box({ key: `tile-${tile.n}`, hover: { scope }, flexDirection: "column", flexShrink: 0,
                width: width + CHROME_COLUMNS, children: [
                    Box({ display: "none", ...grow, flexShrink: 0, height: Math.max(0, zoom.rows - box.rows) }),
                    ...frame(label, width, box, tile.thumb ?
                        picture(`thumb-${tile.n}`, tile.thumb, box, tile.n) :
                        Box({ width: box.columns, height: box.rows, alignItems: "center",
                            justifyContent: "center", children: Text({ dimColor: true, wrap: "truncate",
                                children: tile.thumb === null ? "no preview" : "loading" }) })),
                    Box({ position: "absolute", top: 0, left: 0, display: "none", ...grow,
                        flexDirection: "column", width: inner(zoom, label) + CHROME_COLUMNS,
                        children: thumb ? frame(label, inner(zoom, label), zoom,
                            picture(`zoom-${tile.n}`, thumb, zoom, tile.n)) : [] })
                ] }),
                Box({ display: "none", ...(aside > 0 ? grow : {}), flexShrink: 0, width: Math.max(0, aside) }) ]
        })

        /*  send each drawn picture again shortly after its first drawing in a
            cell box, among a changed set of tiles, resp. as a refined variant
            (while still drawn), as the terminal sporadically misses its
            transmission and then shows a blank box, while a blit always
            sends  */
        const requestId = e.requestId
        const set       = tiles.map((tile) => tile.n).join(",")
        mounted = pictures.map((picture) => ({ requestId, ...picture }))
        for (const { key, thumb, png, box } of pictures) {
            const stamp = `${box.columns}x${box.rows}@${set}#${png.length}`
            if (resent.get(key) === stamp)
                continue
            resent.set(key, stamp)
            const resend = async () => {
                for (const ms of RESEND) {
                    await engine.sleep(ms)
                    if (resent.get(key) !== stamp || !tiles.some((tile) => tile.thumb === thumb))
                        break
                    await engine.blit({ requestId, key, source: { png }, ...box })
                }
            }
            resend().catch(() => {
                /*  ignore a failed sending, as the picture is drawn already  */
            })
        }

        /*  lay out the tiles bottom-aligned from the left  */
        return Box({ flexDirection: "column", children: [
            Box({ flexDirection: "row", alignItems: "flex-end", columnGap: GAP, children: [
                ...drawn,
                ...(hidden > 0 ? [ Text({ dimColor: true, children: `+${hidden}` }) ] : [])
            ] }),
            below
        ] })
    }

    return { start, poke: nudge, reset, render }
}

