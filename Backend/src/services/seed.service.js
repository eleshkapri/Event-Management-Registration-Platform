const bcrypt = require("bcryptjs");
const Organization = require("../models/organization.model");

async function seedDemoOrganization() {
  if (process.env.NODE_ENV === "production") return;
  const count = await Organization.countDocuments();
  if (count > 0) return;

  const passwordHash = await bcrypt.hash("Northstar@2027", 12);
  await Organization.create({
    name: "Northstar Engineering Forum",
    email: "hello@northstarforum.in",
    phone: "+91 98114 52980",
    password: passwordHash,
    logoUrl: "",
    description:
      "Community engineering collective organizing technical conferences, systems workshops, and developer summits.",
    role: "org",
    isActive: true,
  });
}

module.exports = { seedDemoOrganization };
