/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

/*  the voice dictation of Claude (as of 2.1.358) in the chats of the web and terminal board, shared
    by both: a key press starts it, and another one stops and sends it (tap mode), resp. it runs
    while the key is held (hold mode), which Claude recognizes by the repetitions of the key only  */
export type ChatVoiceMode = "hold" | "tap"

/*  the time a key press has for starting a dictation, the time the repetitions of a held key are taken
    as such, while the dictation is not yet recording, and the notices on a failed start and on a start
    refused due to a text in the prompt, resp. without the prompt  */
export const CHAT_DICTATION_MS      = 6 * 1000
export const CHAT_SPACE_MS          = 1 * 1000
export const CHAT_DICTATION_FAILED  =
    "chat: starting the dictation failed (requires an empty prompt, see the chat for the reason)"
export const CHAT_DICTATION_REFUSED = "chat: the dictation requires an empty prompt"
export const CHAT_DICTATION_HIDDEN  = "chat: the dictation requires the prompt of the chat"

/*  the notice on a started recording, telling how to end it, where <held> tells whether the button
    of the dictation (shown as a pulsing dot by both boards) holds the key named <key>  */
export const chatDictationNote = (language: string, mode: ChatVoiceMode, key: string, held: boolean): string => {
    const how = mode === "tap" ? `press ● resp. ${key} to send it` :
        held ? "press ● to stop it" : `release ${key} to stop it`
    return `chat: dictating in ${language} (${how})`
}

/*  the input stopping a recording: a character, Enter, Escape, Ctrl+C, Backspace, or a paste, but no
    report of the terminal or cursor key  */
/*  eslint-disable-next-line no-control-regex  */
export const CHAT_STOP_INPUT = /^(?:[^\x00-\x1f]|[\r\x03\x1b]$|\x1b\[200~|\x1b\[(?:(?:13|27|32|127)(?:;[\d:]+)?|99;5(?::\d)?)(?<!:3)u$)/

/*  the prompt of Claude: its upper border, its first row (with the glyph of the regular resp. of the
    shell mode), and the column of the cursor in it while it is empty (or just shows a placeholder)  */
const PROMPT_BORDER = /^─{3}/
const PROMPT_ROW    = /^[❯!](?:\s|$)/
const PROMPT_COL    = 2

/*  the index of the first row of the prompt in the rows of the screen (-1 for none, like in a dialog)  */
export const promptIndex = (rows: string[]): number =>
    rows.findLastIndex((row, i) => i > 0 && PROMPT_ROW.test(row) && PROMPT_BORDER.test(rows[i - 1]))

/*  whether the prompt is on the screen, as a dialog would take the key of the dictation as its answer  */
export const chatPromptShown = (screen: string): boolean =>
    promptIndex(screen.split("\n")) >= 0

/*  whether Claude records a dictation, by its indicator in the text of its screen: directly above the
    upper border of its prompt ("● REC", resp. "REC · tap to send"), and in the hold mode there or below
    the prompt ("listening…"), so a text of the chat is not mistaken for it, whatever the height of the
    prompt and the statusline  */
export const chatRecording = (screen: string, mode: ChatVoiceMode): boolean => {
    const rows   = screen.split("\n").filter((row) => row.trim() !== "")
    const strip  = (row: string) => row.replace(/\s+/g, "")
    const border = rows.findLastIndex((row, i) => i > 0 && PROMPT_BORDER.test(row) && /(?:●REC|REC·taptosend)$/.test(strip(rows[i - 1])))
    if (border >= 0)
        return true
    const top = promptIndex(rows)
    if (mode === "tap" || top < 0)
        return false
    const bottom = rows.findIndex((row, i) => i > top && PROMPT_BORDER.test(row))
    return (top > 1 && strip(rows[top - 2]).endsWith("listening…"))
        || (bottom >= 0 && rows.slice(bottom + 1).some((row) => row.includes("listening…")))
}

/*  read the prompt around the cursor (at the column <x> and row <y> of the screen of a height), by the
    texts of the rows (resp. of their first columns), or null if there is none: whether it holds a text (once
    the cursor is not at its start), this text (without spaces), and the part of it before the cursor  */
export type ChatPrompt = { filled: boolean, text: string, before: string }
export const chatPrompt = (height: number, x: number, y: number, row: (i: number, cols?: number) => string): ChatPrompt | null => {
    let top = Math.min(y, height - 1)
    while (top > 0 && !PROMPT_BORDER.test(row(top - 1)))
        top--
    if (top <= 0 || !PROMPT_ROW.test(row(top)))
        return null
    let end = y
    while (end < height - 1 && !PROMPT_BORDER.test(row(end + 1)))
        end++
    let text   = ""
    let before = ""
    for (let i = top; i <= end; i++) {
        text += row(i)
        if (i <= y)
            before += i < y ? row(i) : row(i, x)
    }
    return { filled: y !== top || x !== PROMPT_COL, text: text.replace(/\s+/g, ""), before: before.replace(/\s+/g, "") }
}

/*  the prompt text left by a recording of the tap mode which stopped by itself, as the key at its end
    resumes the dictation, kept until it is edited, sent, or cleared, once it had the time to get final  */
const FINAL_MS = 5 * 1000
export class ChatKept {
    private text:  string | null = null
    private final = 0

    /*  keep the text of a recording just stopped by itself, resp. forget it  */
    keep (): void {
        this.text  = ""
        this.final = 0
    }
    forget (): void {
        this.text = null
    }

    /*  tell whether the dictation can be resumed in the prompt (where a panel hiding it keeps the text)  */
    resumable (prompt: ChatPrompt | null): boolean {
        if (this.text === null || prompt === null)
            return false
        if (this.final === 0)
            this.final = Date.now() + FINAL_MS
        if (PROMPT_ROW.test(prompt.text))
            this.text = null
        else if (Date.now() <= this.final)
            this.text = prompt.text
        else if (prompt.text !== this.text)
            this.text = null
        return this.text !== null && prompt.before === prompt.text
    }
}

/*  the interval of the repetitions of a held key, the time they have for showing any effect, and the
    maximum time of a dictation by them (as a forgotten one keeps the microphone on)  */
const REPEAT_MS = 50
const WARMUP_MS = 2 * 1000
const HOLD_MS   = 2 * 60 * 1000

/*  hold the key of the dictation in the hold mode, by repeating its input through <send>, until the
    returned function releases it, resp. until it ends by itself, telling the reason by <ended> (null for
    none to tell): without the prompt on the <screen> (as a dialog would take the key as its answer),
    without a recording, or after the maximum time, or if the screen is not shown (null)  */
export const chatHold = (send: () => void, screen: () => string | null, ended: (why: string | null) => void): (() => void) => {
    const since = Date.now()
    let   limit = WARMUP_MS
    let   heard = 0
    const end   = (why: string | null) => {
        clearInterval(timer)
        ended(why)
    }
    const timer = setInterval(() => {
        const now  = Date.now()
        const text = screen()
        if (text === null) {
            end(null)
            return
        }
        const recording = chatRecording(text, "hold")
        if (recording)
            heard = now
        else if (text.includes("keep holding…"))
            limit = CHAT_DICTATION_MS
        if (!recording && !chatPromptShown(text))
            end(CHAT_DICTATION_HIDDEN)
        else if (heard === 0 && now - since > limit)
            end("chat: starting the dictation failed (see the chat for the reason)")
        else if (heard !== 0 && now - heard > CHAT_SPACE_MS)
            end(null)
        else if (now - since > HOLD_MS)
            end(`chat: dictation stopped after ${HOLD_MS / 60 / 1000} minutes`)
        else
            send()
    }, REPEAT_MS)
    return () => { clearInterval(timer) }
}

