/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

/*  Claude Code function hooks module ("mod", EARLY ACCESS):
    Box rendering, fitting the boxes of a reply (see "ase-tpl-boxed", "ase-tpl-head",
    and "ase-tpl-foot"), which the skills draw for a wide terminal, into a narrower
    one: their edges are cut, and their lines re-wrapped behind the left border,
    where the engine would wrap both without the border.  */

import { uniform, width } from "./ase-mods-common"
import type { ReplyRender } from "./ase-mods-render-refs"

/*  the bullet gutter of a reply, the left border of a box, and the least columns
    from which on a line is taken as pre-wrapped by the skill (at 96 columns)  */
const GUTTER = 2
const BORDER = "│ "
const FULL   = 88

/*  an edge of a box, and the lead of a line inside it: its indentation, its
    glyphs, and its label (if padded for an alignment)  */
const EDGE  = /^[╭╰]─+━+.*?(─*)(┈*)$/
const LEAD  = /^( *(?:[➊-➓●○◉•▶✓✗–-] +)*)((?:\*\*[^*]+\*\*:?|\p{Lu}+) {2,})?/u

/*  an atom of inline Markdown: a character, a link, or (with no width) a mark
    opening or closing an emphasis or a code span  */
type Atom = { text: string, size: number, mark: boolean }

/*  split inline Markdown into its atoms, where a mark without a counterpart is a character  */
const atoms = (text: string): Atom[] => {
    const result: Atom[] = []
    const open = new Set<string>()
    for (const { 0: atom, index } of text.matchAll(/\*\*|\[[^\]\n]*\]\([^)\s]*\)|./gsu)) {
        const mark = /^(?:\*\*?|`)$/.test(atom) && (atom === "`" || !open.has("`")) &&
            (open.has(atom) || /^\S/.test(text.slice(index + atom.length)) && text.includes(atom, index + atom.length + 1))
        if (mark && !open.delete(atom))
            open.add(atom)
        const label = /^\[(.+)\]\(/s.exec(atom)?.[1] ?? atom
        result.push({ text: atom, size: mark ? 0 : width(uniform(label, false, undefined)), mark })
    }
    return result
}

/*  the width of inline Markdown in terminal cells  */
const measure = (text: string): number =>
    atoms(text).reduce((total, { size }) => total + size, 0)

/*  wrap a paragraph of lines to the given columns, with the wrapped lines indented to the
    text behind the lead of their first line, and with the open marks closed at the end of
    each line and opened again on the next one  */
const wrap = (lines: string[], columns: number): string[] => {
    const result: string[] = []
    const open: string[] = []
    let hang = 0
    let line = ""
    let size = 0
    const flush = (indent: number) => {
        result.push(line + open.toReversed().join(""))
        line = " ".repeat(indent) + open.join("")
        size = indent
    }
    const add = (atom: Atom) => {
        if (atom.mark && open.includes(atom.text))
            open.splice(open.indexOf(atom.text), 1)
        else if (atom.mark)
            open.push(atom.text)
        line += atom.text
        size += atom.size
    }
    const all = atoms(lines.join("\n"))
    for (let i = 0, k = -1; i < all.length || k < 0;) {
        if (k < 0 || all[i]!.text === "\n") {
            /*  start the next line (with its indentation before the opened marks), whose
                label is only kept free below it if enough columns are left  */
            if (k++ >= 0) {
                const indent = lines[k]!.search(/\S|$/)
                flush(indent)
                i += 1 + indent
            }
            const [ lead, glyphs ] = LEAD.exec(lines[k]!)!
            hang = [ lead, glyphs! ].map(measure).find((n) => n <= columns / 2) ?? 0
            continue
        }

        /*  take the next word with the blanks before it  */
        let blanks = i
        while (all[blanks]?.text === " ")
            blanks++
        let end = blanks
        while (end < all.length && all[end]!.text !== " " && all[end]!.text !== "\n")
            end++
        const word = all.slice(blanks, end).reduce((total, atom) => total + atom.size, 0)
        if (size + blanks - i + word > columns && size > hang)
            flush(hang)
        else
            all.slice(i, blanks).forEach(add)

        /*  place the word, chopped if it is longer than a line  */
        for (const atom of all.slice(blanks, end)) {
            if (size + atom.size > columns && size > hang)
                flush(hang)
            add(atom)
        }
        i = end
    }
    flush(0)
    return result
}

/*  join the lines pre-wrapped by the skill: a line continues the previous one if it has no lead of its
    own, is indented like it or its text, and starts with a word which did not fit onto it any more  */
const join = (lines: string[]): string[] => {
    const result: string[] = []
    let last = ""
    for (const line of lines) {
        const [ lead ] = LEAD.exec(line)!
        const before   = LEAD.exec(result.at(-1) ?? "")!
        if (result.length > 0 && lead.trim() === ""
            && [ measure(before[0]), before[0].search(/\S|$/) ].includes(lead.length)
            && measure(last) + 1 + measure(line.trim().split(" ")[0]!) > FULL)
            result[result.length - 1] += ` ${line.trim()}`
        else
            result.push(line)
        last = line
    }
    return result
}

/*  fit the boxes of a text into the given columns  */
const fitted = (text: string, columns: number): string => {
    const lines  = text.split("\n")
    const result: string[] = []
    for (let i = 0; i < lines.length; i++) {
        /*  cut an edge at its end  */
        const edge = EDGE.exec(lines[i]!)
        if (edge === null) {
            result.push(lines[i]!)
            continue
        }
        const [ line, bar, dots ] = edge
        const keep = Math.max(0, bar!.length + dots!.length - Math.max(0, measure(line) - columns))
        result.push(line.slice(0, line.length - bar!.length - dots!.length) +
            bar!.slice(0, Math.max(0, keep - dots!.length)) + dots!.slice(0, keep))

        /*  re-wrap the lines below it, paragraph by paragraph, if one of them is too long  */
        let end = i + 1
        while (end < lines.length && lines[end]!.startsWith("│"))
            end++
        const body = lines.slice(i + 1, end)
        if (body.every((line) => measure(line) <= columns))
            result.push(...body)
        else
            for (let k = 0, from = 0; k <= body.length; k++)
                if (k === body.length || /^│\s*$/.test(body[k]!)) {
                    const part = body.slice(from, k).map((line) => line.replace(/^│ ?/, "").trimEnd())
                    if (part.length > 0)
                        result.push(...wrap(join(part), columns - BORDER.length).map((line) => BORDER + line))
                    if (k < body.length)
                        result.push("│")
                    from = k + 1
                }
        i = end - 1
    }
    return result.join("\n")
}

/*  the box rendering: its state and its operations  */
export const modRenderBox = () => {
    /*  the last known width of the terminal  */
    let columns = 80

    /*  fit the boxes of a reply into the terminal, for all further drawing of the reply  */
    const fit = (e: ReplyRender): ReplyRender => {
        columns = e.viewport?.columns ?? columns
        if (e.props.isSummary === true || !/^[╭╰]─+━/m.test(e.props.text))
            return e
        return { ...e, props: { ...e.props, text: fitted(e.props.text, columns - GUTTER - 1) } }
    }

    return { fit }
}

