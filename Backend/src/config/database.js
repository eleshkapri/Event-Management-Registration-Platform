const mongoose = require("mongoose");

let memoryServer = null;

function isPlaceholderUri(uri) {
  if (!uri || !String(uri).trim()) return true;
  return uri.includes("<username>") || uri.includes("<password>");
}

async function connectToDB(uriOverride) {
  const configuredUri = uriOverride || process.env.MONGO_URI;
  let targetUri = configuredUri;

  if (isPlaceholderUri(configuredUri)) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("MONGO_URI must be configured in production.");
    }
    const { MongoMemoryServer } = require("mongodb-memory-server");
    memoryServer = await MongoMemoryServer.create({
      binary: { version: process.env.MONGOMS_VERSION || "7.0.14" },
    });
    targetUri = memoryServer.getUri("eventcraft_db");
    console.warn(
      "Notice: MONGO_URI not set in Backend/.env; running against isolated local MongoDB Memory Server for development."
    );
  }

  await mongoose.connect(targetUri, {
    serverSelectionTimeoutMS: 8000,
  });
  console.log("Connected to MongoDB Database successfully");
}

async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

module.exports = { connectToDB, disconnectDB };
