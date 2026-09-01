import mongoose from 'mongoose';

const AlbumSchema = new mongoose.Schema({
    albumId: { type: Number, required: true, unique: true },
    name: { type: String, required: true, unique: true },
    cover: { type: String, required: true },
    board: { type: String, required: true },
}, {
    timestamps: true,
    versionKey: false
});

export default mongoose.model("Album", AlbumSchema);