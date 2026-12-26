/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

/*  a button of the button bar above the terminal of a chat (a task or board chat in the web and
    terminal board, shared by both): its id, its label (prefixed by a glyph of a single column), and the
    keystrokes it sends to the agent tool, where "\n" stands for the Enter key  */
export type ChatButton = {
    id:    "exit" | "esc" | "reboot" | "research" | "edit" | "grill" | "lint" | "condense" | "estimate" | "draft",
    label: string,
    keys:  string
}

/*  the buttons of the button bar  */
export const chatButtons: ChatButton[] = [
    { id: "exit",     label: "⏻ EXIT",     keys: "/exit\n" },
    { id: "esc",      label: "⎋ ESC",      keys: "\x1b" },
    { id: "reboot",   label: "↻ REBOOT",   keys: "/ase-task-reboot --ground\n" },
    { id: "research", label: "⌕ RESEARCH", keys: "/ase-task-research --refine\n" },
    { id: "edit",     label: "✎ EDIT",     keys: "/ase-task-edit --quiet --interactive\n" },
    { id: "grill",    label: "⁇ GRILL",    keys: "/ase-task-grill --until MUST --force\n" },
    { id: "lint",     label: "✓ LINT",     keys: "/ase-task-lint\n" },
    { id: "condense", label: "⇲ CONDENSE", keys: "/ase-task-condense\n" },
    { id: "estimate", label: "≈ ESTIMATE", keys: "/ase-task-estimate --force\n" },
    { id: "draft",    label: "▶ DRAFT",    keys: "/ase-task-implement --draft\n" }
]

/*  the delay between the input chunks of the keystrokes of a button  */
const CHUNK_DELAY_MS = 100

/*  send the keystrokes of a button through <send>: its texts, and each Enter (as "\r", like a
    terminal sends it) as an input chunk of its own after a delay, so the agent tool takes it as
    a key press of its own, instead of as a line break within a pasted text  */
export const chatButtonSend = async (button: ChatButton, send: (data: string) => void): Promise<void> => {
    const chunks = button.keys.split(/(\n)/).filter((chunk) => chunk !== "")
    for (let i = 0; i < chunks.length; i++) {
        if (i > 0)
            await new Promise((resolve) => setTimeout(resolve, CHUNK_DELAY_MS))
        send(chunks[i] === "\n" ? "\r" : chunks[i])
    }
}

/*  whether Claude records a dictation, by its footer in the text of its screen (without spaces)  */
export const chatRecording = (text: string): boolean => /●REC(?![A-Za-z])|REC·tap/.test(text)

/*  the time a Space has for starting a dictation, the time the repetitions of a held Space are taken
    as such, while the dictation is not yet recording, and the notice on a failed start  */
export const CHAT_DICTATION_MS     = 6 * 1000
export const CHAT_SPACE_MS         = 1 * 1000
export const CHAT_DICTATION_FAILED =
    "chat: starting the dictation failed (requires an empty prompt, see the chat for the reason)"

