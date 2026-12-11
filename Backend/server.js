require("dotenv").config();
const app = require("./src/app");
const { connectToDB } = require("./src/config/database");
const { verifyEmailTransport } = require("./src/services/email.service");
const { seedDemoOrganization } = require("./src/services/seed.service");

const PORT = process.env.PORT || 3000;

async function startServer() {
  try {
    await connectToDB();
    if (process.env.NODE_ENV !== "production" && process.env.DISABLE_DEV_SEED !== "true") {
      await seedDemoOrganization();
    }
    app.listen(PORT, () => {
      console.log(`EventCraft API running on port ${PORT}`);
      verifyEmailTransport();
    });
  } catch (err) {
    console.error("Failed to start EventCraft Backend:", err.message);
    process.exit(1);
  }
}

startServer();
