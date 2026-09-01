import sharp from "sharp";
import fs from "fs";
import path from "path";

const THUMB_WIDTH = 360;   // plenty sharp for a masonry grid tile
const THUMB_QUALITY = 72;

// Generates <thumbsDir>/<filename-as-.jpg> from <fullPath> if it doesn't
// already exist, then returns the thumb's path on disk. Cheap on repeat
// calls — just an fs.existsSync check once cached.
export async function ensureThumb(fullPath, thumbsDir, filename) {
    const thumbName = filename.replace(/\.[^.]+$/, ".jpg"); // normalize to .jpg regardless of source format
    const thumbPath = path.join(thumbsDir, thumbName);

    if (fs.existsSync(thumbPath)) return thumbPath;

    fs.mkdirSync(thumbsDir, { recursive: true });

    await sharp(fullPath)
        .rotate() // respect EXIF orientation
        .resize({ width: THUMB_WIDTH, withoutEnlargement: true })
        .jpeg({ quality: THUMB_QUALITY })
        .toFile(thumbPath);

    return thumbPath;
}