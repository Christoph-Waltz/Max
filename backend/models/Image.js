import mongoose from "mongoose";

const ImageSchema = new mongoose.Schema({
    title: { type: String, required: true, },
    albumId: { type: mongoose.Schema.Types.ObjectId, ref: "Album", required: true, },
    path: { type: String, required: true, },
}, {
    timestamps: true,
    versionKey: false,
});

ImageSchema.index(
    { title: 1, albumId: 1 },
    { unique: true }
);

export default mongoose.model("Image", ImageSchema);