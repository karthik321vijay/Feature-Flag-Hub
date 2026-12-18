const mongoose = require('mongoose');

// One document per flag + environment + day, incremented on every evaluation.
const statSchema = new mongoose.Schema({
  flagKey: { type: String, required: true },
  environment: { type: String, required: true },
  day: { type: String, required: true }, // YYYY-MM-DD (UTC)
  enabledCount: { type: Number, default: 0 },
  disabledCount: { type: Number, default: 0 },
});

statSchema.index({ flagKey: 1, environment: 1, day: 1 }, { unique: true });

module.exports = mongoose.model('EvaluationStat', statSchema);
