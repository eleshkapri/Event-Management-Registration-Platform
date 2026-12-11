const fs = require("fs");
const path = require("path");
const test = require("node:test");
const assert = require("node:assert/strict");
const { MongoMemoryServer } = require("mongodb-memory-server");
const mongoose = require("mongoose");
const app = require("../src/app");
const Event = require("../src/models/event.model");
const Organization = require("../src/models/organization.model");
const { UPLOAD_ROOT, deleteUploadedFile } = require("../src/middlewares/upload.middleware");
const { escapeCsvCell } = require("../src/controllers/management.controller");
const { seedDemoOrganization } = require("../src/services/seed.service");
const { sanitizeText } = require("../src/utils/security");

const VALID_PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

let mongoServer;
let server;
let baseUrl;
const cleanupUrls = [];

test.before(async () => {
  process.env.JWT_SECRET = "test_secret_key_for_security_hardening_suite_2027";
  process.env.EMAIL_TRANSPORT = "json";
  process.env.ADMIN_EMAIL = "admin@eventcraft.in";
  process.env.ADMIN_PASSWORD = "AdminCraft@2027";
  mongoServer = await MongoMemoryServer.create({
    binary: { version: process.env.MONGOMS_VERSION || "7.0.14" },
  });
  await mongoose.connect(mongoServer.getUri("eventcraft_security_test"));
  await seedDemoOrganization();
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  delete process.env.EMAIL_TRANSPORT;
  delete process.env.ADMIN_EMAIL;
  delete process.env.ADMIN_PASSWORD;
  await Promise.all(cleanupUrls.map((u) => deleteUploadedFile(u)));
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
  if (server) await new Promise((resolve) => server.close(resolve));
});

test("Security & Hardening Verification Across Modules 1-10", async (t) => {
  let orgACookie = "";
  let orgAToken = "";
  let orgBToken = "";

  await t.test("Authenticate Org A and register Org B", async () => {
    const loginA = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "hello@northstarforum.in",
        password: "Northstar@2027",
      }),
    });
    assert.equal(loginA.status, 200);
    orgACookie = loginA.headers.get("set-cookie").split(";")[0];
    orgAToken = (await loginA.json()).token;

    const regB = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Security Verifier Org",
        email: "sec@verifier.test",
        phone: "+91 98111 44556",
        password: "VerifierPass@2027",
        description: "Org verifying cross-tenant upload isolation and CSRF boundaries.",
      }),
    });
    assert.equal(regB.status, 201);
    orgBToken = (await regB.json()).token;
  });

  await t.test("Blocks nested HTML tags, leading-whitespace CSV formulas, and enforces CSRF guard on cookie requests", async () => {
    assert.equal(sanitizeText("<scr<script>ipt>hello<b>", 100), "hello");
    assert.equal(escapeCsvCell(" \uFEFF=CMD()"), `"' \uFEFF=CMD()"`);

    const csrfCrossSite = await fetch(`${baseUrl}/api/events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: orgACookie,
        Origin: "https://evil-attacker.example",
        "Sec-Fetch-Site": "cross-site",
        "X-Requested-With": "XMLHttpRequest",
      },
      body: JSON.stringify({ name: "CSRF Forged" }),
    });
    assert.equal(csrfCrossSite.status, 403);

    const sandboxNullOrigin = await fetch(`${baseUrl}/api/events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: orgACookie,
        Origin: "null",
        "Sec-Fetch-Site": "cross-site",
        "X-Requested-With": "XMLHttpRequest",
      },
      body: JSON.stringify({ name: "Null Origin Forged" }),
    });
    assert.equal(sandboxNullOrigin.status, 403);

    const prevClientUrl = process.env.CLIENT_URL;
    process.env.CLIENT_URL = "https://eventcraft-platform.example";
    try {
      // Plain cross-site HTML form submission without X-Requested-With header must still be rejected
      const missingHeader = await fetch(`${baseUrl}/api/auth/logout`, {
        method: "POST",
        headers: {
          Cookie: orgACookie,
          Origin: "https://eventcraft-platform.example",
          "Sec-Fetch-Site": "cross-site",
        },
      });
      assert.equal(missingHeader.status, 403);

      // Legitimate split-host SPA request from allowlisted CLIENT_URL with XHR header must pass
      const allowedSplitOriginLogin = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: orgACookie,
          Origin: "https://eventcraft-platform.example",
          "Sec-Fetch-Site": "cross-site",
          "X-Requested-With": "XMLHttpRequest",
        },
        body: JSON.stringify({
          email: "hello@northstarforum.in",
          password: "Northstar@2027",
        }),
      });
      assert.equal(allowedSplitOriginLogin.status, 200);
    } finally {
      if (prevClientUrl === undefined) delete process.env.CLIENT_URL;
      else process.env.CLIENT_URL = prevClientUrl;
    }
  });

  await t.test("Prevents cross-tenant /uploads/ file deletion IDOR across organizations", async () => {
    const formA = new FormData();
    formA.append("image", new Blob([VALID_PNG_BYTES], { type: "image/png" }), "org-a-banner.png");
    const upRes = await fetch(`${baseUrl}/api/uploads`, {
      method: "POST",
      headers: { Authorization: `Bearer ${orgAToken}` },
      body: formA,
    });
    assert.equal(upRes.status, 201);
    const orgAFileUrl = (await upRes.json()).url;
    cleanupUrls.push(orgAFileUrl);
    const filename = path.basename(orgAFileUrl);
    assert.equal(fs.existsSync(path.join(UPLOAD_ROOT, filename)), true);

    // Org B tries to claim Org A's uploaded file on an event and then delete that event
    const evBRes = await fetch(`${baseUrl}/api/events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgBToken}`,
      },
      body: JSON.stringify({
        name: "Org B Ownership Attempt",
        description: "Attempting cross-tenant asset deletion on cleanup.",
        category: "Workshop",
        date: "2027-09-10",
        mode: "online",
        meetingLink: "https://meet.verifier.test/room",
        contactEmail: "sec@verifier.test",
        bannerUrl: orgAFileUrl,
        maxCapacity: 25,
      }),
    });
    assert.equal(evBRes.status, 201);
    const evBId = (await evBRes.json()).event.id;

    const delB = await fetch(`${baseUrl}/api/events/${evBId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${orgBToken}` },
    });
    assert.equal(delB.status, 200);

    // Org A's file MUST still exist on disk
    assert.equal(fs.existsSync(path.join(UPLOAD_ROOT, filename)), true);
  });

  await t.test("Blocks untrusted Origin poisoning in QR/URLs, honeypot spam bots, and keeps dotted form labels working", async () => {
    const evRes = await fetch(`${baseUrl}/api/events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({
        name: "Dotted Form Security Summit",
        description: "Verifies dotted form field keys, origin poisoning guard, and ticket link redaction.",
        category: "Conference",
        date: "2027-11-15",
        mode: "hybrid",
        venue: "Main Convention Hall",
        meetingLink: "https://secret-stream.northstarforum.in/live",
        contactEmail: "sec@northstarforum.in",
        maxCapacity: 10,
      }),
    });
    assert.equal(evRes.status, 201);
    const created = (await evRes.json()).event;

    // Logout token blacklist must block draft preview
    const tempLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "hello@northstarforum.in",
        password: "Northstar@2027",
      }),
    });
    const tempToken = (await tempLogin.json()).token;
    await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tempToken}` },
    });
    const revokedDraftCheck = await fetch(`${baseUrl}/api/public/events/${created.slug}`, {
      headers: { Authorization: `Bearer ${tempToken}` },
    });
    assert.equal(revokedDraftCheck.status, 404);

    // Save custom form with a dotted label ("B.Tech Year")
    const formRes = await fetch(`${baseUrl}/api/events/${created.id}/form`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({
        formFields: [
          { id: "fld_n", label: "Full Name", type: "short_text", required: true },
          { id: "fld_e", label: "Email Address", type: "email", required: true },
          { id: "fld_p", label: "Phone Number", type: "phone", required: true },
          { id: "fld_dot", label: "B.Tech Year", type: "short_text", required: true },
        ],
      }),
    });
    assert.equal(formRes.status, 200);

    await fetch(`${baseUrl}/api/events/${created.id}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({ status: "published" }),
    });

    const tierId = created.ticketCategories[0].id;

    // Honeypot bot rejection without consuming capacity
    const spamRes = await fetch(`${baseUrl}/api/public/events/${created.slug}/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ticketCategoryId: tierId,
        _hp_website: "http://spam-bot.invalid",
        submittedData: {
          "Full Name": "Spam Bot",
          "Email Address": "spam@bot.test",
          "Phone Number": "+91 98111 99988",
          "B.Tech Year": "3rd",
        },
      }),
    });
    assert.equal(spamRes.status, 400);

    // Valid attendee with spoofed Origin header -> phishing URL must NOT reflect attacker domain
    const regRes = await fetch(`${baseUrl}/api/public/events/${created.slug}/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://phishing.attacker.example",
      },
      body: JSON.stringify({
        ticketCategoryId: tierId,
        submittedData: {
          "Full Name": "Riya Sen",
          "Email Address": "riya.sen@example.in",
          "Phone Number": "+91 98777 66554",
          "B.Tech Year": "3rd Year",
        },
      }),
    });
    assert.equal(regRes.status, 201);
    const regBody = await regRes.json();
    assert.ok(!regBody.confirmation.ticketUrl.includes("phishing.attacker.example"));
    assert.equal(regBody.confirmation.submittedData["B.Tech Year"], "3rd Year");

    // Closing the event must redact secret meetingLink from notepadSummary too
    await fetch(`${baseUrl}/api/events/${created.id}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({ status: "closed" }),
    });

    const closedPassRes = await fetch(
      `${baseUrl}/api/public/tickets/${regBody.confirmation.registrationId}`
    );
    assert.equal(closedPassRes.status, 200);
    const closedPassBody = await closedPassRes.json();
    assert.equal(closedPassBody.ticket.event.meetingLink, "");
    assert.ok(!closedPassBody.ticket.notepadSummary.includes("secret-stream.northstarforum.in"));

    // Deactivated organization's ticket passes must return 404
    const orgDoc = await Organization.findOne({ email: "hello@northstarforum.in" });
    await Organization.updateOne({ _id: orgDoc._id }, { $set: { isActive: false } });
    const inactivePassRes = await fetch(
      `${baseUrl}/api/public/tickets/${regBody.confirmation.registrationId}`
    );
    assert.equal(inactivePassRes.status, 404);
    await Organization.updateOne({ _id: orgDoc._id }, { $set: { isActive: true } });
  });

  await t.test("Enforces strict brute-force rate limit on POST /api/admin/login", async () => {
    let hit429 = false;
    for (let i = 0; i < 12; i += 1) {
      const attempt = await fetch(`${baseUrl}/api/admin/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "admin@eventcraft.in",
          password: `WrongAttempt#${i}`,
        }),
      });
      if (attempt.status === 429) {
        hit429 = true;
        break;
      }
    }
    assert.equal(hit429, true);
  });

  await t.test("Production seeding respects DISABLE_DEV_SEED and preserves existing custom admins", async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevDisableSeed = process.env.DISABLE_DEV_SEED;
    try {
      process.env.NODE_ENV = "production";
      process.env.DISABLE_DEV_SEED = "true";
      const adminCountBefore = await Organization.countDocuments({ role: "admin" });
      await seedDemoOrganization();
      const adminCountAfterDisabled = await Organization.countDocuments({ role: "admin" });
      assert.equal(adminCountAfterDisabled, adminCountBefore);
    } finally {
      if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevNodeEnv;
      if (prevDisableSeed === undefined) delete process.env.DISABLE_DEV_SEED;
      else process.env.DISABLE_DEV_SEED = prevDisableSeed;
    }
  });
});
