const crypto = require('crypto');
const DuplicateShield = require('../models/DuplicateShield');

function hashKey(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

async function claimDuplicateShield(value, windowMs = 60000) {
  const bucket = Math.floor(Date.now() / windowMs);
  const key = `${hashKey(value)}:${bucket}`;

  try {
    await DuplicateShield.create({ key });
    return true;
  } catch (error) {
    if (error?.code === 11000) return false;
    console.error('Duplicate shield failed:', error);
    return true;
  }
}

module.exports = { claimDuplicateShield };
