import express from "express";
import mongoose from "mongoose";
import multer from "multer";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { fileURLToPath } from "url";
import Character from "../models/Character.js";
import Chapter from "../models/Chapter.js";

const router = express.Router();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MEDIA = path.join(__dirname, "..", "storage", "novel", "media");
const MEDIA_URL = "/storage/novel/media/";

router.use(express.json({ limit: "20mb" }));

const MAX_MEDIA_BYTES = 20 * 1024 * 1024;
const SWEEP_EVERY_MS = 60 * 1000;
const ORPHAN_GRACE_MS = 10 * 60 * 1000;

const DEFAULT_CHARACTERS = [
    { id: "c1", name: "Character 1", color: "#e0a96d" },
    { id: "c2", name: "Character 2", color: "#7fb2e5" },
    { id: "c3", name: "Character 3", color: "#d98ca8" },
];

const emptyChapter = n => ({
    type: "doc",
    content: [
        { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: `Chapter ${n}` }] },
        { type: "paragraph" },
    ],
});

const MEDIA_TYPES = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/gif": ".gif",
    "image/webp": ".webp",
    "video/mp4": ".mp4",
    "video/webm": ".webm",
};

const mediaUpload = multer({
    storage: multer.diskStorage({
        destination: (req, file, cb) => {
            fs.mkdirSync(MEDIA, { recursive: true });
            cb(null, MEDIA);
        },
        filename: (req, file, cb) => {
            cb(null, `${Date.now()}-${crypto.randomBytes(4).toString("hex")}${MEDIA_TYPES[file.mimetype]}`);
        },
    }),
    limits: { fileSize: MAX_MEDIA_BYTES },
    fileFilter: (req, file, cb) => {
        MEDIA_TYPES[file.mimetype] ? cb(null, true) : cb(new Error("Use a PNG, JPG, GIF, WEBP, MP4 or WEBM file"));
    },
}).single("file");

const validCharacters = list =>
    Array.isArray(list) && list.length <= 12 &&
    list.every(c =>
        c && typeof c.id === "string" && /^[a-z0-9]{1,12}$/i.test(c.id) &&
        typeof c.name === "string" && c.name.trim() && c.name.length <= 40 &&
        typeof c.color === "string" && /^#[0-9a-f]{6}$/i.test(c.color)
    ) &&
    new Set(list.map(c => c.id)).size === list.length;

const validDoc = doc => doc && typeof doc === "object" && doc.type === "doc" && Array.isArray(doc.content);

// Every uploaded file a chapter's content points to
function collectMedia(doc) {
    const found = new Set();
    (function walk(node) {
        if (!node || typeof node !== "object") return;
        if (node.type === "media" && typeof node.attrs?.src === "string" && node.attrs.src.startsWith(MEDIA_URL)) {
            found.add(node.attrs.src);
        }
        if (Array.isArray(node.content)) node.content.forEach(walk);
    })(doc);
    return [...found];
}

// Deletes uploaded files that no chapter uses any more. Files younger than the grace period are
// kept: they may belong to a change that hasn't been saved yet, or to something you can still undo.
let lastSweep = 0;
async function sweepMedia() {
    if (Date.now() - lastSweep < SWEEP_EVERY_MS) return;
    lastSweep = Date.now();

    // chapters saved before the media list existed get it filled in first
    const legacy = await Chapter.find({ media: { $exists: false } }).select("content");
    for (const chapter of legacy) {
        await Chapter.updateOne({ _id: chapter._id }, { $set: { media: collectMedia(chapter.content) } });
    }

    const used = new Set((await Chapter.distinct("media")).map(src => src.slice(MEDIA_URL.length)));
    if (!fs.existsSync(MEDIA)) return;

    for (const file of fs.readdirSync(MEDIA)) {
        if (used.has(file)) continue;
        const { mtimeMs } = fs.statSync(path.join(MEDIA, file));
        if (Date.now() - mtimeMs > ORPHAN_GRACE_MS) fs.rmSync(path.join(MEDIA, file), { force: true });
    }
}


// GET /api/novel  →  characters + chapter list (created on first visit)
router.get("/", async (req, res) => {
    try {
        if (!(await Character.exists({}))) {
            // keep the characters of the old single "novels" document if it exists
            const legacy = await mongoose.connection.db.collection("novels").findOne();
            const list = validCharacters(legacy?.characters) && legacy.characters.length ? legacy.characters : DEFAULT_CHARACTERS;
            await Character.insertMany(list.map((c, i) => ({ id: c.id, name: c.name, color: c.color, order: i })));
        }

        if (!(await Chapter.exists({}))) {
            await Chapter.create({ title: "Chapter 1", order: 1, content: emptyChapter(1), media: [] });
        }

        const characters = await Character.find().sort({ order: 1 }).select("id name color -_id").lean();
        const chapters = await Chapter.find().sort({ order: 1 }).select("title order wordCount updatedAt").lean();
        res.status(200).json({ characters, chapters });
    } catch (err) {
        res.status(500).json({ msg: err.message });
    }
});


// PUT /api/novel/characters  →  replaces the character list
router.put("/characters", async (req, res) => {
    try {
        const list = req.body.characters;
        if (!validCharacters(list)) return res.status(400).json({ msg: "Invalid characters" });

        await Character.bulkWrite([
            ...list.map((c, i) => ({
                updateOne: {
                    filter: { id: c.id },
                    update: { $set: { name: c.name.trim(), color: c.color.toLowerCase(), order: i } },
                    upsert: true,
                },
            })),
            { deleteMany: { filter: { id: { $nin: list.map(c => c.id) } } } },
        ]);

        res.status(200).json({ characters: list });
    } catch (err) {
        res.status(500).json({ msg: err.message });
    }
});


// POST /api/novel/chapters  →  a new empty chapter at the end
router.post("/chapters", async (req, res) => {
    try {
        const last = await Chapter.findOne().sort({ order: -1 }).select("order");
        const order = (last?.order ?? 0) + 1;
        const chapter = await Chapter.create({ title: `Chapter ${order}`, order, content: emptyChapter(order), media: [] });
        res.status(201).json(chapter);
    } catch (err) {
        res.status(500).json({ msg: err.message });
    }
});


// GET /api/novel/chapters/:id
router.get("/chapters/:id", async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ msg: "Invalid chapter id" });
        const chapter = await Chapter.findById(req.params.id);
        if (!chapter) return res.status(404).json({ msg: "Chapter not found" });
        res.status(200).json(chapter);
    } catch (err) {
        res.status(500).json({ msg: err.message });
    }
});


// PATCH /api/novel/chapters/:id  →  autosave
router.patch("/chapters/:id", async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.isValidObjectId(id)) return res.status(400).json({ msg: "Invalid chapter id" });
        if (!validDoc(req.body.content)) return res.status(400).json({ msg: "Invalid content" });

        const current = await Chapter.findById(id).select("title wordCount");
        if (!current) return res.status(404).json({ msg: "Chapter not found" });

        const title = typeof req.body.title === "string" && req.body.title.trim() ? req.body.title.trim().slice(0, 200) : current.title;
        const wordCount = Number.isFinite(req.body.wordCount) ? Math.max(0, Math.floor(req.body.wordCount)) : current.wordCount;

        const chapter = await Chapter.findByIdAndUpdate(
            id,
            { $set: { content: req.body.content, title, wordCount, media: collectMedia(req.body.content) } },
            { new: true }
        ).select("title order wordCount updatedAt");

        sweepMedia().catch(() => { });

        res.status(200).json(chapter);
    } catch (err) {
        res.status(500).json({ msg: err.message });
    }
});


// POST /api/novel/media  →  upload an image, GIF or video (20 MB max)
router.post("/media", (req, res) => {
    mediaUpload(req, res, err => {
        if (err) {
            const tooBig = err.code === "LIMIT_FILE_SIZE";
            return res.status(tooBig ? 413 : 400).json({ msg: tooBig ? "File is larger than 20 MB" : err.message });
        }
        if (!req.file) return res.status(400).json({ msg: "No file uploaded" });
        res.status(201).json({
            src: `${MEDIA_URL}${req.file.filename}`,
            kind: req.file.mimetype.startsWith("video/") ? "video" : "image",
        });
    });
});


export default router;
