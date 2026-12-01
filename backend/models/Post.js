import mongoose from 'mongoose';

const postSchema = new mongoose.Schema({
    postId: { type: String, required: true, unique: true },
    title: { type: String, required: true },
    models: [{ type: String, required: true }],
    production: { type: String, required: true },
    cover: { type: String, unique: true },
    link: { type: String, required: true, unique: true }
}, {
    timestamps: true,
    versionKey: false
});

export default mongoose.model("Post", postSchema);