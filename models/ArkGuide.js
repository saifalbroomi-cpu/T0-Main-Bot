const mongoose = require('mongoose');

const arkGuideSchema = new mongoose.Schema({
  guildId: { type: String, required: true, index: true },
  guideId: { type: String, required: true },
  categoryId: { type: String, required: true, index: true },
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
  questionText: { type: String, default: '' },
  mapName: { type: String, default: '' },
  locationName: { type: String, default: '' },
  coordinates: { type: String, default: '' },
  description: { type: String, default: '' },
  recommendedDino: { type: String, default: '' },
  recommendedTool: { type: String, default: '' },
  dangerLevel: { type: String, default: '' },
  tips: [{ type: String }],
  codeBlock: { type: String, default: '' },
  codeLanguage: { type: String, default: '' },
  imageUrl: { type: String, default: '' },
  thumbnailUrl: { type: String, default: '' },
  footerText: { type: String, default: '' },
  buttonLabel: { type: String, default: '' },
  extraFields: [{
    name: { type: String, required: true },
    value: { type: String, required: true },
    inline: { type: Boolean, default: true },
  }],
  visible: { type: Boolean, default: true },
  sortOrder: { type: Number, default: 0 },
}, { timestamps: true });

arkGuideSchema.index({ guildId: 1, guideId: 1 }, { unique: true });

module.exports = mongoose.model('ArkGuide', arkGuideSchema);
