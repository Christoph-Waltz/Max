import mongoose from 'mongoose';

const chapterSchema = new mongoose.Schema({
    title: { type: String, default: "Untitled chapter" },
    order: { type: Number, required: true, unique: true },
    content: { type: mongoose.Schema.Types.Mixed, required: true },
    wordCount: { type: Number, default: 0 },
    media: [{ type: String }]
}, {
    timestamps: true,
    versionKey: false,
    minimize: false
});

export default mongoose.model("Chapter", chapterSchema);
