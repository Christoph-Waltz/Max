import express from "express";
import mongoose from "mongoose";
import multer from "multer";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { fileURLToPath } from "url";
import Novel from "../models/Novel.js";
import Chapter from "../models/Chapter.js";
import ChapterSnapshot from "../models/ChapterSnapshot.js";

const router = express.Router();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MEDIA = path.join(__dirname, "..", "storage", "novel", "media");

router.use(express.json({ limit: "20mb" }));

const SNAPSHOT_EVERY_MS = 10 * 60 * 1000;
const SNAPSHOTS_KEPT = 50;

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
    limits: { fileSize: 200 * 1024 * 1024 },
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


// GET /api/novel  →  the novel + chapter list (created on first visit)
router.get("/", async (req, res) => {
    try {
        let novel = await Novel.findOne();
        if (!novel) novel = await Novel.create({ characters: DEFAULT_CHARACTERS });

        if (!(await Chapter.exists({}))) {
            await Chapter.create({ title: "Chapter 1", order: 1, content: emptyChapter(1) });
        }

        const chapters = await Chapter.find().sort({ order: 1 }).select("title order wordCount updatedAt").lean();
        res.status(200).json({ novel, chapters });
    } catch (err) {
        res.status(500).json({ msg: err.message });
    }
});


// PATCH /api/novel  →  title and characters
router.patch("/", async (req, res) => {
    try {
        const updates = {};

        if (typeof req.body.title === "string" && req.body.title.trim()) updates.title = req.body.title.trim().slice(0, 200);

        if (req.body.characters !== undefined) {
            if (!validCharacters(req.body.characters)) return res.status(400).json({ msg: "Invalid characters" });
            updates.characters = req.body.characters.map(c => ({ id: c.id, name: c.name.trim(), color: c.color.toLowerCase() }));
        }

        const novel = await Novel.findOneAndUpdate({}, { $set: updates }, { new: true });
        if (!novel) return res.status(404).json({ msg: "Novel not found" });
        res.status(200).json(novel);
    } catch (err) {
        res.status(500).json({ msg: err.message });
    }
});


// POST /api/novel/chapters  →  a new empty chapter at the end
router.post("/chapters", async (req, res) => {
    try {
        const last = await Chapter.findOne().sort({ order: -1 }).select("order");
        const order = (last?.order ?? 0) + 1;
        const chapter = await Chapter.create({ title: `Chapter ${order}`, order, content: emptyChapter(order) });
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

        const current = await Chapter.findById(id);
        if (!current) return res.status(404).json({ msg: "Chapter not found" });

        // keep the state before this save when the last snapshot is old enough
        const lastSnap = await ChapterSnapshot.findOne({ chapter: id }).sort({ createdAt: -1 }).select("createdAt");
        if (!lastSnap || Date.now() - lastSnap.createdAt.getTime() > SNAPSHOT_EVERY_MS) {
            await ChapterSnapshot.create({ chapter: id, content: current.content, wordCount: current.wordCount });
            const stale = await ChapterSnapshot.find({ chapter: id }).sort({ createdAt: -1 }).skip(SNAPSHOTS_KEPT).select("_id");
            if (stale.length) await ChapterSnapshot.deleteMany({ _id: { $in: stale.map(s => s._id) } });
        }

        const title = typeof req.body.title === "string" && req.body.title.trim() ? req.body.title.trim().slice(0, 200) : current.title;
        const wordCount = Number.isFinite(req.body.wordCount) ? Math.max(0, Math.floor(req.body.wordCount)) : current.wordCount;

        const chapter = await Chapter.findByIdAndUpdate(id, { $set: { content: req.body.content, title, wordCount } }, { new: true })
            .select("title order wordCount updatedAt");
        res.status(200).json(chapter);
    } catch (err) {
        res.status(500).json({ msg: err.message });
    }
});


// POST /api/novel/media  →  upload an image, GIF or video
router.post("/media", (req, res) => {
    mediaUpload(req, res, err => {
        if (err) return res.status(400).json({ msg: err.message });
        if (!req.file) return res.status(400).json({ msg: "No file uploaded" });
        res.status(201).json({
            src: `/storage/novel/media/${req.file.filename}`,
            kind: req.file.mimetype.startsWith("video/") ? "video" : "image",
        });
    });
});


export default router;
