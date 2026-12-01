import mongoose from 'mongoose';

const novelSchema = new mongoose.Schema({
    title: { type: String, default: "Untitled novel" },
    characters: [{
        _id: false,
        id: { type: String, required: true },
        name: { type: String, required: true },
        color: { type: String, required: true }
    }]
}, {
    timestamps: true,
    versionKey: false
});

export default mongoose.model("Novel", novelSchema);
