require('dns').setServers(['8.8.8.8', '1.1.1.1']);
const mongoose = require('mongoose');

let isConnected = false;

async function connectDatabase() {
  if (isConnected) return;

  try {
    await mongoose.connect(process.env.MONGODB_URI, {
      dbName: 't0-bot',
    });
    isConnected = true;
    console.log('✅ Connected to MongoDB!');
  } catch (err) {
    console.error('❌ MongoDB connection failed:', err);
    process.exit(1);
  }
}

mongoose.connection.on('disconnected', () => {
  console.log('⚠️ MongoDB disconnected. Reconnecting...');
  isConnected = false;
  connectDatabase();
});

module.exports = { connectDatabase };
