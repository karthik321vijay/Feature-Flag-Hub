const mongoose = require('mongoose');

const apiKeySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    environment: { type: String, enum: ['dev', 'staging', 'prod'], required: true },
    prefix: { type: String, required: true }, // shown in the UI so keys can be told apart
    keyHash: { type: String, required: true, unique: true, select: false }, // sha256 of the full key
    revoked: { type: Boolean, default: false },
    lastUsedAt: { type: Date },
    createdBy: { type: String, required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ApiKey', apiKeySchema);
