const test = require("node:test");
const assert = require("node:assert/strict");
const { MongoMemoryServer } = require("mongodb-memory-server");
const mongoose = require("mongoose");
const app = require("../src/app");
const { deleteUploadedFile } = require("../src/middlewares/upload.middleware");
const { seedDemoOrganization } = require("../src/services/seed.service");

const VALID_PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

let mongoServer;
let server;
let baseUrl;
const createdUploadUrls = [];

test.before(async () => {
  process.env.JWT_SECRET = "test_secret_key_for_module4_builder_verification";
  mongoServer = await MongoMemoryServer.create({
    binary: { version: process.env.MONGOMS_VERSION || "7.0.14" },
  });
  await mongoose.connect(mongoServer.getUri("eventcraft_module4_test"));
  await seedDemoOrganization();
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await Promise.all(createdUploadUrls.map((u) => deleteUploadedFile(u)));
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
  if (server) await new Promise((resolve) => server.close(resolve));
});

test("Module 4 Landing Page Builder API, Validation & Cross-Org Protection", async (t) => {
  let orgAToken = "";
  let orgBToken = "";
  let targetEventId = "";

  await t.test("Authenticate seeded Org A, obtain event ID, and register Org B", async () => {
    const loginA = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "hello@northstarforum.in",
        password: "Northstar@2027",
      }),
    });
    assert.equal(loginA.status, 200);
    orgAToken = (await loginA.json()).token;

    const listRes = await fetch(`${baseUrl}/api/events`, {
      headers: { Authorization: `Bearer ${orgAToken}` },
    });
    const listBody = await listRes.json();
    assert.equal(listRes.status, 200);
    const techfest = listBody.events.find((e) => e.slug === "techfest-2027");
    assert.ok(techfest);
    assert.equal(techfest.landingPageConfig.sections.length, 7);
    targetEventId = techfest.id;

    const formB = new FormData();
    formB.append("name", "Vanguard Builders Guild");
    formB.append("email", "admin@vanguardguild.in");
    formB.append("phone", "+91 98333 44556");
    formB.append("password", "Vanguard#2027");
    formB.append("description", "External org validating builder route isolation.");
    const regB = await fetch(`${baseUrl}/api/auth/register`, { method: "POST", body: formB });
    assert.equal(regB.status, 201);
    orgBToken = (await regB.json()).token;
  });

  await t.test("PUT /api/events/:id/landing-page rejects unauthenticated (401) and cross-org (403)", async () => {
    const payload = {
      templateId: "summit-split",
      themeColorId: "teal",
      fontId: "inter",
      heroHeadline: "Unauthorized Tamper Headline",
      heroSubheadline: "Blocked attempt",
      highlights: ["Item"],
      sections: [],
    };

    const unauth = await fetch(`${baseUrl}/api/events/${targetEventId}/landing-page`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    assert.equal(unauth.status, 401);

    const crossOrg = await fetch(`${baseUrl}/api/events/${targetEventId}/landing-page`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgBToken}`,
      },
      body: JSON.stringify(payload),
    });
    assert.equal(crossOrg.status, 403);
  });

  await t.test("PUT /api/events/:id/landing-page validates templates, colors, media URLs, and rejects unsafe values (400)", async () => {
    const badTemplate = await fetch(`${baseUrl}/api/events/${targetEventId}/landing-page`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({
        templateId: "unknown-template",
        themeColorId: "coral",
        fontId: "jakarta",
        heroHeadline: "Valid Headline",
        sections: [],
      }),
    });
    assert.equal(badTemplate.status, 400);

    const badBlobBanner = await fetch(`${baseUrl}/api/events/${targetEventId}/landing-page`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({
        templateId: "editorial-warm",
        themeColorId: "coral",
        fontId: "jakarta",
        heroHeadline: "Valid Headline",
        bannerUrl: "blob:http://localhost:5173/1234-5678",
        sections: [],
      }),
    });
    assert.equal(badBlobBanner.status, 400);
  });

  await t.test("Owner updates template, theme, custom banner, highlights, reorders/toggles sections, and sanitizes HTML", async () => {
    const upForm = new FormData();
    upForm.append("image", new Blob([VALID_PNG_BYTES], { type: "image/png" }), "custom-hero.png");
    const upRes = await fetch(`${baseUrl}/api/uploads`, {
      method: "POST",
      headers: { Authorization: `Bearer ${orgAToken}` },
      body: upForm,
    });
    assert.equal(upRes.status, 201);
    const { url: uploadedBanner } = await upRes.json();
    createdUploadUrls.push(uploadedBanner);

    const updateRes = await fetch(`${baseUrl}/api/events/${targetEventId}/landing-page`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({
        templateId: "summit-split",
        themeColorId: "ocean",
        fontId: "inter",
        heroHeadline: "<b>TechFest 2027</b> Reimagined",
        heroSubheadline: "<script>alert(1)</script>Live systems conference rebuilt visually.",
        highlights: ["7 interactive engineering tracks", "Free pass with QR check-in"],
        bannerUrl: uploadedBanner,
        sections: [
          {
            id: "sec_speakers",
            type: "speakers",
            title: "Featured Speakers",
            enabled: true,
            data: {
              items: [
                {
                  name: "<b>Aarti Rao</b>",
                  role: "Distinguished Engineer",
                  bio: "Architects cloud databases.<img src=x onerror=alert(1)>",
                },
              ],
            },
          },
          {
            id: "sec_faqs",
            type: "faqs",
            title: "Questions",
            enabled: false,
            data: {
              items: [{ q: "Parking?", a: "Free campus parking at Gate 2." }],
            },
          },
        ],
      }),
    });

    const body = await updateRes.json();
    assert.equal(updateRes.status, 200);
    assert.equal(body.event.bannerUrl, uploadedBanner);
    assert.equal(body.event.landingPageConfig.templateId, "summit-split");
    assert.equal(body.event.landingPageConfig.themeColorId, "ocean");
    assert.equal(body.event.landingPageConfig.fontId, "inter");
    assert.equal(body.event.landingPageConfig.heroHeadline, "TechFest 2027 Reimagined");
    assert.equal(body.event.landingPageConfig.heroSubheadline, "alert(1)Live systems conference rebuilt visually.");
    assert.equal(body.event.landingPageConfig.sections.length, 2);
    assert.equal(body.event.landingPageConfig.sections[0].type, "speakers");
    assert.equal(body.event.landingPageConfig.sections[0].data.items[0].name, "Aarti Rao");
    assert.equal(body.event.landingPageConfig.sections[1].enabled, false);

    // Reload via GET /api/events/:id confirms MongoDB persistence
    const reloadRes = await fetch(`${baseUrl}/api/events/${targetEventId}`, {
      headers: { Authorization: `Bearer ${orgAToken}` },
    });
    const reloadBody = await reloadRes.json();
    assert.equal(reloadRes.status, 200);
    assert.equal(reloadBody.event.landingPageConfig.templateId, "summit-split");
    assert.equal(reloadBody.event.landingPageConfig.sections[0].id, "sec_speakers");
    assert.equal(reloadBody.event.landingPageConfig.sections[1].enabled, false);
  });
});
