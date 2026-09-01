import express from "express";
import Album from "../models/Album.js";
import multer from "multer";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { ensureThumb } from "../utils/thumbnail.js";

const router = express.Router();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STORAGE = path.join(__dirname, "..", "storage");
const GALLERY = path.join(STORAGE, "gallery");

const IMAGE_EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".avif"]);

// Fisher-Yates — unbiased, no risk of duplicate/skipped entries (unlike
// naive `sort(() => Math.random() - 0.5)`, which is neither uniform nor safe).
function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

function countImages(albumId) {
    const imagesFolder = path.join(GALLERY, `album-${albumId}`, "images");
    if (!fs.existsSync(imagesFolder)) return 0;
    return fs
        .readdirSync(imagesFolder, { withFileTypes: true })
        .filter(f => f.isFile() && IMAGE_EXT.has(path.extname(f.name).toLowerCase()))
        .length;
}

function listImages(albumId) {
    const imagesFolder = path.join(GALLERY, `album-${albumId}`, "images");
    if (!fs.existsSync(imagesFolder)) return [];

    const files = fs
        .readdirSync(imagesFolder, { withFileTypes: true })
        .filter(f => f.isFile() && IMAGE_EXT.has(path.extname(f.name).toLowerCase()))
        .map(f => f.name)
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true })); // 001, 002, ... 010

    return files.map((filename, index) => ({
        id: `${albumId}/${filename}`,
        index,
        path: `http://localhost:5000/api/storage/gallery/album-${albumId}/images/${encodeURIComponent(filename)}`,
        thumb: `http://localhost:5000/api/albums/${albumId}/thumb/${encodeURIComponent(filename)}`,
    }));
}

function formatPaths(album) {
    const obj = typeof album.toObject === "function" ? album.toObject() : { ...album };
    obj.cover = `http://localhost:5000/api${obj.cover}`;
    obj.board = `http://localhost:5000/api${obj.board}`;
    obj.count = countImages(obj.albumId);
    return obj;
}

const albumUpload = multer({
    storage: multer.diskStorage({
        destination: (req, file, cb) => {
            const folder = path.join(GALLERY, `album-${req.params.albumId}`);

            // destination() runs once PER FILE — we upload two (cover, board) —
            // so by the time the second file arrives, the folder the FIRST
            // file just created for THIS SAME request already exists. That's
            // expected, not a conflict, so skip the check entirely once this
            // request has already passed it and made the folder itself.
            if (req._albumFolderCreated) {
                return cb(null, folder);
            }

            // Belt-and-suspenders: even though the route-level check below
            // already refuses to reach here if this album exists, this second
            // guard protects against a race (two near-simultaneous requests
            // for the same id both passing the check before either writes).
            // Under NO circumstances should this ever write into a folder
            // that already has content in it.
            if (fs.existsSync(folder)) {
                return cb(new Error(
                    `A folder already exists at storage/gallery/album-${req.params.albumId}, ` +
                    `but no matching album was found in the database. Delete that folder manually ` +
                    `if it's stale (e.g. left over from a previous failed attempt), or pick a different id.`
                ));
            }

            fs.mkdirSync(folder, { recursive: true });
            fs.mkdirSync(path.join(folder, "images"), { recursive: true });
            req._albumFolderCreated = true;
            cb(null, folder);
        },
        filename: (req, file, cb) => {
            cb(null, file.fieldname === "cover" ? "cover.jpg" : "board.jpg");
        },
    }),
    limits: { fileSize: 15 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        if (!file.mimetype.startsWith("image/"))
            return cb(new Error(`${file.fieldname} must be an image`));
        cb(null, true);
    },
}).fields([{ name: "cover", maxCount: 1 }, { name: "board", maxCount: 1 }]);

// ── GET /api/albums ─────────────────────────────────────────────────────────
router.get("/", async (req, res) => {
    try {
        const albums = await Album.find({}).lean();
        res.status(200).json(shuffle(albums.map(formatPaths)));
    } catch (err) {
        res.status(500).json({ msg: err.message });
    }
});

// ── GET /api/albums/:albumId ─────────────────────────────────────────────────
router.get("/:albumId", async (req, res) => {
    try {
        const albumId = req.params.albumId;
        const album = await Album.findOne({ albumId }).lean();
        if (!album) return res.status(404).json({ msg: `Album ${albumId} not found` });

        res.status(200).json({
            ...formatPaths(album),
            images: listImages(albumId),
        });
    } catch (err) {
        res.status(500).json({ msg: err.message });
    }
});

// ── GET /api/albums/:albumId/thumb/:filename ──────────────────────────────────
// Generates a small cached copy on first request; every request after that
// is just a disk read (fs.existsSync + toFile already happened once).
router.get("/:albumId/thumb/:filename", async (req, res) => {
    try {
        const { albumId, filename } = req.params;
        const albumFolder = path.join(GALLERY, `album-${albumId}`);
        const fullPath = path.join(albumFolder, "images", filename);
        const thumbsDir = path.join(albumFolder, ".thumbs");

        if (!fs.existsSync(fullPath)) return res.status(404).json({ msg: "Image not found" });

        const thumbPath = await ensureThumb(fullPath, thumbsDir, filename);
        // Express/`send` refuses any path segment starting with "." by default
        // (dotfiles: "ignore" → silent 404) — .thumbs/ would otherwise never
        // actually be served, even though the file exists on disk.
        res.sendFile(thumbPath, { dotfiles: "allow" });
    } catch (err) {
        res.status(500).json({ msg: err.message });
    }
});

// ── POST /api/albums/:albumId ─────────────────────────────────────────────────
// albumId lives in the URL (not the multipart body) specifically so it's
// available BEFORE multer starts writing anything to disk. Checking
// existence here means a duplicate id is rejected with zero filesystem
// writes — nothing is ever created, let alone deleted, for an id collision.
router.post("/:albumId", async (req, res) => {
    try {
        const { albumId } = req.params;

        if (!/^[0-9]+$/.test(albumId)) {
            return res.status(400).json({ msg: "Album id must be a positive integer" });
        }
        if (await Album.exists({ albumId })) {
            return res.status(400).json({ msg: `Album ${albumId} already exists` });
        }
    } catch (err) {
        return res.status(500).json({ msg: err.message });
    }

    albumUpload(req, res, async err => {
        if (err) return res.status(400).json({ msg: err.message });

        const { albumId } = req.params;

        // Safe to delete here — we've already confirmed above that this id
        // didn't exist before this request started, so this folder can only
        // be the one multer just created for THIS attempt, never pre-existing
        // user data.
        const cleanup = () => {
            const folder = path.join(GALLERY, `album-${albumId}`);
            if (fs.existsSync(folder)) fs.rmSync(folder, { recursive: true, force: true });
        };

        try {
            const { name } = req.body;

            if (!name?.trim()) { cleanup(); return res.status(400).json({ msg: "Name is required" }); }
            if (!req.files?.cover) { cleanup(); return res.status(400).json({ msg: "Cover image is required" }); }
            if (!req.files?.board) { cleanup(); return res.status(400).json({ msg: "Board image is required" }); }
            if (await Album.exists({ name })) { cleanup(); return res.status(400).json({ msg: "An album with this name already exists" }); }

            const album = await Album.create({
                albumId,
                name: name.trim(),
                cover: `/storage/gallery/album-${albumId}/cover.jpg`,
                board: `/storage/gallery/album-${albumId}/board.jpg`,
            });

            res.status(201).json(formatPaths(album));
        } catch (err) {
            cleanup();
            res.status(500).json({ msg: err.message });
        }
    });
});

export default router;