import mongoose from 'mongoose';

const characterSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    color: { type: String, required: true },
    order: { type: Number, default: 0 }
}, {
    versionKey: false
});

export default mongoose.model("Character", characterSchema);
