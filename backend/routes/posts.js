import express from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import Post from "../models/Post.js";
import { cleanName, parseLink, uniqueNames } from "../utils/posts.js";

const router = express.Router();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const POSTS = path.join(__dirname, "..", "storage", "posts");

const coverUrl = postId => `/storage/posts/${postId}.png`;
const coverFile = postId => path.join(POSTS, `${postId}.png`);

function formatPaths(post) {
    const obj = typeof post.toObject === "function" ? post.toObject() : { ...post };
    obj.cover = `http://localhost:5000/api${obj.cover}`;
    return obj;
}

function modelNames(body) {
    const raw = body["models[]"] ?? body.models ?? [];
    return uniqueNames((Array.isArray(raw) ? raw : [raw]).map(cleanName).filter(Boolean));
}

async function nextPostId() {
    const [last] = await Post.aggregate([
        { $group: { _id: null, max: { $max: { $toInt: "$postId" } } } },
    ]);
    return String((last?.max ?? 0) + 1);
}

const coverUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        file.mimetype === "image/png" ? cb(null, true) : cb(new Error("Cover must be a PNG"));
    },
}).fields([{ name: "cover", maxCount: 1 }]);

const upload = (req, res, next) => {
    coverUpload(req, res, err => {
        if (err) return res.status(400).json({ msg: err.message });
        next();
    });
};

function writeCover(postId, buffer) {
    fs.mkdirSync(POSTS, { recursive: true });
    fs.writeFileSync(coverFile(postId), buffer);
}


// GET /api/posts
router.get("/", async (req, res) => {
    try {
        const { postId, limit } = req.query;
        const count = "count" in req.query;

        if ("next" in req.query) {
            return res.status(200).json({ next: Number(await nextPostId()) });
        }

        if (postId) {
            const post = await Post.findOne({ postId });
            if (!post) return res.status(404).json({ msg: "Post not found" });
            return res.status(200).json(formatPaths(post));
        }

        if (count && !limit) {
            return res.status(200).json({ count: await Post.countDocuments() });
        }

        let mq = Post.find().sort({ createdAt: -1 });
        if (limit) mq = mq.limit(Number(limit));
        const posts = await mq.lean();

        if (count) {
            return res.status(200).json({ count: await Post.countDocuments(), data: posts.map(formatPaths) });
        }

        res.status(200).json(posts.map(formatPaths));
    } catch (err) {
        res.status(500).json({ msg: err.message });
    }
});


// POST /api/posts
router.post("/", upload, async (req, res) => {
    let written = null;

    try {
        const title = req.body.title?.trim();
        const production = req.body.production?.trim();
        const models = modelNames(req.body);
        const cover = req.files?.cover?.[0];

        if (!req.body.link?.trim()) return res.status(400).json({ msg: "Link is required" });
        const parsed = parseLink(req.body.link);
        if (!parsed) return res.status(400).json({ msg: "Invalid link. Example: https://x.com/user/status/1234567890" });
        if (!title) return res.status(400).json({ msg: "Title is required" });
        if (!production) return res.status(400).json({ msg: "Production is required" });
        if (!models.length) return res.status(400).json({ msg: "Post should have at least one model" });
        if (!cover) return res.status(400).json({ msg: "Cover image is required" });

        if (await Post.exists({ link: parsed.link })) return res.status(409).json({ msg: "This post is already in your collection" });

        const postId = await nextPostId();

        writeCover(postId, cover.buffer);
        written = coverFile(postId);

        const post = await Post.create({
            postId,
            title,
            models,
            production,
            cover: coverUrl(postId),
            link: parsed.link,
        });

        res.status(201).json(formatPaths(post));
    } catch (err) {
        if (written) fs.rmSync(written, { force: true });
        if (err.code === 11000) return res.status(409).json({ msg: "This post is already in your collection" });
        res.status(500).json({ msg: err.message });
    }
});


// PATCH /api/posts?postId=
router.patch("/", upload, async (req, res) => {
    try {
        const postId = req.query.postId?.trim();
        if (!postId) return res.status(400).json({ msg: "Query param ?postId= is required" });

        const post = await Post.findOne({ postId });
        if (!post) return res.status(404).json({ msg: "Post not found" });

        const updates = {};

        if (req.body.link?.trim()) {
            const parsed = parseLink(req.body.link);
            if (!parsed) return res.status(400).json({ msg: "Invalid link. Example: https://x.com/user/status/1234567890" });
            if (await Post.exists({ link: parsed.link, postId: { $ne: postId } })) {
                return res.status(409).json({ msg: "Another post already uses this link" });
            }
            updates.link = parsed.link;
        }

        if (req.body.title?.trim()) updates.title = req.body.title.trim();
        if (req.body.production?.trim()) updates.production = req.body.production.trim();

        if ("models[]" in req.body || "models" in req.body) {
            const models = modelNames(req.body);
            if (!models.length) return res.status(400).json({ msg: "Post should have at least one model" });
            updates.models = models;
        }

        const cover = req.files?.cover?.[0];
        if (cover) updates.updatedAt = new Date();
        if (!Object.keys(updates).length) return res.status(200).json(formatPaths(post));

        const updated = await Post.findOneAndUpdate({ postId }, { $set: updates }, { new: true, runValidators: true });

        if (cover) writeCover(postId, cover.buffer);

        res.status(200).json(formatPaths(updated));
    } catch (err) {
        if (err.code === 11000) return res.status(409).json({ msg: "Another post already uses this link" });
        res.status(500).json({ msg: err.message });
    }
});


// DELETE /api/posts?postId=
router.delete("/", async (req, res) => {
    try {
        const postId = req.query.postId?.trim();
        if (!postId || !/^\d+$/.test(postId)) return res.status(400).json({ msg: "Query param ?postId= is required" });

        const post = await Post.findOneAndDelete({ postId });
        if (!post) return res.status(404).json({ msg: "Post not found" });

        fs.rmSync(coverFile(postId), { force: true });

        res.status(200).json({ msg: "Post deleted" });
    } catch (err) {
        res.status(500).json({ msg: err.message });
    }
});


export default router;
