const mongoose = require('mongoose');

const ENVIRONMENTS = ['dev', 'staging', 'prod'];
const OPERATORS = ['equals', 'not_equals', 'contains', 'starts_with', 'ends_with', 'in'];

const ruleSchema = new mongoose.Schema(
  {
    attribute: { type: String, required: true, trim: true }, // e.g. "email", "country"
    operator: { type: String, enum: OPERATORS, required: true },
    value: { type: mongoose.Schema.Types.Mixed, required: true }, // string, or string[] for "in"
  },
  { _id: false }
);

const environmentSchema = new mongoose.Schema(
  {
    enabled: { type: Boolean, default: false },
    rolloutPercentage: { type: Number, default: 0, min: 0, max: 100 },
    rules: { type: [ruleSchema], default: [] },
  },
  { _id: false }
);

const flagSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, default: '', maxlength: 500 },
    archived: { type: Boolean, default: false },
    killed: { type: Boolean, default: false }, // global kill switch: forces false everywhere
    environments: {
      dev: { type: environmentSchema, default: () => ({}) },
      staging: { type: environmentSchema, default: () => ({}) },
      prod: { type: environmentSchema, default: () => ({}) },
    },
    createdBy: { type: String, required: true },
  },
  { timestamps: true }
);

flagSchema.index({ name: 'text', key: 'text', description: 'text' });

module.exports = mongoose.model('Flag', flagSchema);
module.exports.ENVIRONMENTS = ENVIRONMENTS;
module.exports.OPERATORS = OPERATORS;
