/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

/*  encode an image as JPEG, scaled by a factor and on white, as JPEG has no transparency  */
const encode = async (bitmap: ImageBitmap, scale: number): Promise<Blob | null> => {
    const canvas  = document.createElement("canvas")
    canvas.width  = Math.max(1, Math.round(bitmap.width  * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext("2d")
    if (context === null)
        return null
    context.fillStyle = "white"
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.imageSmoothingQuality = "high"
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return new Promise((resolve) => { canvas.toBlob(resolve, "image/jpeg", 0.9) })
}

/*  shrink an image to at most <max> bytes as a JPEG image, keeping its resolution as far as possible
    (null if the browser cannot read it, and for a GIF image, as it would lose its animation),
    where Safari on iOS supports a canvas of at most 16 megapixels only  */
export const shrinkImage = async (image: Blob, max: number): Promise<Blob | null> => {
    const bitmap = image.type !== "image/gif" ? await createImageBitmap(image).catch(() => null) : null
    if (bitmap === null)
        return null
    let scale  = Math.min(1, Math.sqrt(16 * 1000 * 1000 / (bitmap.width * bitmap.height)))
    let result = await encode(bitmap, scale)
    for (let i = 0; i < 8 && (result === null || result.size > max); i++) {
        scale *= result === null ? 0.5 : Math.min(0.9, Math.sqrt(max / result.size))
        result = await encode(bitmap, scale)
    }
    bitmap.close()
    return result !== null && result.size <= max ? result : null
}

