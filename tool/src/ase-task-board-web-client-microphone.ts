/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

/*  the audio worklet converting the microphone into raw PCM (signed 16 bit little endian, 16 kHz,
    mono) in chunks of 50 ms: it averages the samples of each output sample, resp. repeats the last
    one for a slower microphone (as not all browsers resample a microphone themselves)  */
const WORKLET = `
registerProcessor("ase-microphone", class extends AudioWorkletProcessor {
    constructor () {
        super()
        this.sum   = 0
        this.count = 0
        this.phase = 0
        this.last  = 0
        this.chunk = new Int16Array(800)
        this.fill  = 0
    }
    process (inputs) {
        for (const sample of inputs[0][0] ?? []) {
            this.sum += sample
            this.count++
            this.phase += 16000
            while (this.phase >= sampleRate) {
                this.phase -= sampleRate
                if (this.count > 0)
                    this.last = Math.max(-1, Math.min(1, this.sum / this.count))
                this.sum   = 0
                this.count = 0
                this.chunk[this.fill++] = Math.round(this.last * 32767)
                if (this.fill === this.chunk.length) {
                    this.port.postMessage(this.chunk.buffer, [ this.chunk.buffer ])
                    this.chunk = new Int16Array(800)
                    this.fill  = 0
                }
            }
        }
        return true
    }
})
`

/*  the open microphone, and the opening of it (on a gesture of the user, asking for the permission
    on the first time): its audio goes to the WebSocket <url> of the service until it is closed resp.
    until the service resp. a failure ends it, told by <ended> (regularly or not)  */
export type Microphone = { close: () => void }
export const micOpen = async (url: string, ended: (regular: boolean) => void): Promise<Microphone> => {
    /*  created at once, as some browsers start it only within the gesture itself  */
    const context = new AudioContext()
    let   stream  = null as MediaStream | null
    let   ws      = null as WebSocket | null
    let   open    = true
    const close   = () => {
        if (!open)
            return
        open = false
        stream?.getTracks().forEach((track) => { track.stop() })
        ws?.close(1000)
        context.close().catch(() => {})
    }
    try {
        /*  the browser hides the devices from an insecure page (other than of the local machine)  */
        const devices = navigator.mediaDevices as MediaDevices | undefined
        if (devices === undefined)
            throw new Error("requires a secure connection (HTTPS)")
        const module = URL.createObjectURL(new Blob([ WORKLET ], { type: "text/javascript" }))
        const socket = ws = new WebSocket(url)
        socket.binaryType = "arraybuffer"
        const opened = new Promise<void>((resolve, reject) => {
            socket.onopen  = () => { resolve() }
            socket.onclose = () => { reject(new Error("no connection to the service")) }
        })
        opened.catch(() => {})
        try {
            await context.audioWorklet.addModule(module)
        }
        finally {
            URL.revokeObjectURL(module)
        }
        stream = await devices.getUserMedia({
            audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true }
        })
        await opened
        await context.resume()
        const end = (regular: boolean) => {
            if (open) {
                close()
                ended(regular)
            }
        }
        socket.onclose = (ev) => { end(ev.code === 1000) }
        if (socket.readyState !== WebSocket.OPEN)
            throw new Error("no connection to the service")
        stream.getAudioTracks()[0].onended = () => { end(false) }
        const node = new AudioWorkletNode(context, "ase-microphone")
        node.port.onmessage = (ev: MessageEvent<ArrayBuffer>) => {
            if (socket.readyState === WebSocket.OPEN)
                socket.send(ev.data)
        }

        /*  connected to the (silent) output, as some browsers process only what is heard  */
        context.createMediaStreamSource(stream).connect(node).connect(context.destination)
        return { close }
    }
    catch (err: unknown) {
        close()
        throw err
    }
}
