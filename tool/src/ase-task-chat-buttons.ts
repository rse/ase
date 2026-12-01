/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

/*  a button of the button bar above the terminal of a task chat (in the web and terminal board,
    shared by both): its label and the keystrokes it sends to the agent tool, where "\n" stands
    for the Enter key, resp. none for suspending the chat instead (like Alt+X, while the agent
    tool keeps running)  */
export type ChatButton = { label: string, keys: string | null }

/*  the buttons of the button bar  */
export const chatButtons: ChatButton[] = [
    { label: "SUSPEND", keys: null },
    { label: "EXIT",    keys: "/exit\n" },
    { label: "EDIT",    keys: "/ase-task-edit --quiet --interactive\n" },
    { label: "GRILL",   keys: "/ase-task-grill --until MUST --force\n" },
    { label: "REBOOT",  keys: "/ase-task-reboot --ground\n" }
]

/*  the delay between the input chunks of the keystrokes of a button  */
const CHUNK_DELAY_MS = 100

/*  send the keystrokes of a button through <send>: its texts, and each Enter (as "\r", like a
    terminal sends it) as an input chunk of its own after a delay, so the agent tool takes it as
    a key press of its own, instead of as a line break within a pasted text (nothing for a button
    suspending the chat, which its caller handles)  */
export const chatButtonSend = async (button: ChatButton, send: (data: string) => void): Promise<void> => {
    const chunks = (button.keys ?? "").split(/(\n)/).filter((chunk) => chunk !== "")
    for (let i = 0; i < chunks.length; i++) {
        if (i > 0)
            await new Promise((resolve) => setTimeout(resolve, CHUNK_DELAY_MS))
        send(chunks[i] === "\n" ? "\r" : chunks[i])
    }
}

