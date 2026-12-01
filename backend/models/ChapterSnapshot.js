import mongoose from 'mongoose';

const snapshotSchema = new mongoose.Schema({
    chapter: { type: mongoose.Schema.Types.ObjectId, ref: "Chapter", required: true },
    content: { type: mongoose.Schema.Types.Mixed, required: true },
    wordCount: { type: Number, default: 0 }
}, {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
    minimize: false
});

snapshotSchema.index({ chapter: 1, createdAt: -1 });

export default mongoose.model("ChapterSnapshot", snapshotSchema);
