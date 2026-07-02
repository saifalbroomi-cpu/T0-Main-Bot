const mongoose = require('mongoose');

const duplicateShieldSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  createdAt: { type: Date, default: Date.now, expires: 120 },
});

module.exports = mongoose.model('DuplicateShield', duplicateShieldSchema);
