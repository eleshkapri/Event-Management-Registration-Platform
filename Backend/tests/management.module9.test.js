const test = require("node:test");
const assert = require("node:assert/strict");
const { MongoMemoryServer } = require("mongodb-memory-server");
const mongoose = require("mongoose");
const app = require("../src/app");
const { escapeCsvCell, escapeRegexLiteral } = require("../src/controllers/management.controller");
const { seedDemoOrganization } = require("../src/services/seed.service");

let mongoServer;
let server;
let baseUrl;

test.before(async () => {
  process.env.JWT_SECRET = "test_secret_key_for_module9_management_verification";
  process.env.EMAIL_TRANSPORT = "json";
  mongoServer = await MongoMemoryServer.create({
    binary: { version: process.env.MONGOMS_VERSION || "7.0.14" },
  });
  await mongoose.connect(mongoServer.getUri("eventcraft_module9_test"));
  await seedDemoOrganization();
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  delete process.env.EMAIL_TRANSPORT;
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
  if (server) await new Promise((resolve) => server.close(resolve));
});

test("Module 9 Event Management Analytics, Participant Search/Filter, CSV Export & Cross-Org Isolation", async (t) => {
  let orgAToken = "";
  let orgBToken = "";
  let techfest = null;

  await t.test("Authenticate seeded Org A and register separate Org B", async () => {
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
    techfest = listBody.events.find((e) => e.slug === "techfest-2027");
    assert.ok(techfest);

    const regB = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Rival Org Events",
        email: "rival@otherorg.test",
        phone: "+91 90000 11223",
        password: "RivalPassword@2027",
        description: "Independent tenant organization used to verify Module 9 isolation.",
      }),
    });
    assert.equal(regB.status, 201);
    orgBToken = (await regB.json()).token;
  });

  await t.test("Blocks unauthenticated (401) and cross-org (403) access across analytics, participants, and export", async () => {
    for (const path of [
      `/api/events/${techfest.id}/analytics`,
      `/api/events/${techfest.id}/participants`,
      `/api/events/${techfest.id}/participants/export`,
    ]) {
      const noAuth = await fetch(`${baseUrl}${path}`);
      assert.equal(noAuth.status, 401);

      const crossOrg = await fetch(`${baseUrl}${path}`, {
        headers: { Authorization: `Bearer ${orgBToken}` },
      });
      assert.equal(crossOrg.status, 403);
    }
  });

  await t.test("Returns real DB event analytics and updates immediately on new registration", async () => {
    const initialRes = await fetch(`${baseUrl}/api/events/${techfest.id}/analytics`, {
      headers: { Authorization: `Bearer ${orgAToken}` },
    });
    assert.equal(initialRes.status, 200);
    const initialBody = await initialRes.json();
    assert.equal(initialBody.analytics.totalRegistrations, 174);
    assert.equal(initialBody.analytics.seatsRemaining, 76);
    assert.equal(initialBody.analytics.categoryBreakdown.length, 3);
    assert.equal(initialBody.analytics.registrationsOverTime.length > 0, true);

    const vipTier = techfest.ticketCategories.find((c) => c.name.includes("VIP"));
    assert.ok(vipTier);

    // Submit real registration with a CSV-formula-like dynamic answer to verify escaping later
    const regRes = await fetch(`${baseUrl}/api/public/events/techfest-2027/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ticketCategoryId: vipTier.id,
        submittedData: {
          "Full Name": "Meenakshi Sundaram",
          "Email Address": "meenakshi.s@labs.example.org",
          "Phone Number": "+91 98451 67890",
          "College / Company": "=SUM(A1:A2)",
          "Current Track": "Backend / Full-Stack",
          "Afternoon Session Preference": "Open Q&A Panel",
          "Topics or Questions for Speakers": "Multi-tenant CSV sanitization.",
        },
      }),
    });
    assert.equal(regRes.status, 201);

    const updatedRes = await fetch(`${baseUrl}/api/events/${techfest.id}/analytics`, {
      headers: { Authorization: `Bearer ${orgAToken}` },
    });
    const updatedBody = await updatedRes.json();
    assert.equal(updatedBody.analytics.totalRegistrations, 175);
    assert.equal(updatedBody.analytics.seatsRemaining, 75);
  });

  await t.test("Searches safely by name, email, phone, and filters by ticket category & date without ReDoS", async () => {
    assert.equal(escapeRegexLiteral("a+b.(c)?"), "a\\+b\\.\\(c\\)\\?");

    // Bad query parameters cleanly rejected
    const badCat = await fetch(`${baseUrl}/api/events/${techfest.id}/participants?categoryId=bad_id`, {
      headers: { Authorization: `Bearer ${orgAToken}` },
    });
    assert.equal(badCat.status, 400);

    const badDate = await fetch(`${baseUrl}/api/events/${techfest.id}/participants?date=not-a-date`, {
      headers: { Authorization: `Bearer ${orgAToken}` },
    });
    assert.equal(badDate.status, 400);

    // Regex metacharacters in search never cause 500
    const regexSearch = await fetch(
      `${baseUrl}/api/events/${techfest.id}/participants?search=${encodeURIComponent(".*+?[]()")}`,
      { headers: { Authorization: `Bearer ${orgAToken}` } }
    );
    assert.equal(regexSearch.status, 200);
    assert.equal((await regexSearch.json()).participants.length, 0);

    // Search by partial phone + VIP category + today UTC date
    const vipTier = techfest.ticketCategories.find((c) => c.name.includes("VIP"));
    const todayIso = new Date().toISOString().slice(0, 10);
    const matchRes = await fetch(
      `${baseUrl}/api/events/${techfest.id}/participants?search=${encodeURIComponent("98451 67890")}&categoryId=${vipTier.id}&date=${todayIso}`,
      { headers: { Authorization: `Bearer ${orgAToken}` } }
    );
    assert.equal(matchRes.status, 200);
    const matchBody = await matchRes.json();
    assert.equal(matchBody.participants.length, 1);
    assert.equal(matchBody.participants[0].participantName, "Meenakshi Sundaram");
    assert.equal(matchBody.participants[0].answers["Current Track"], "Backend / Full-Stack");
  });

  await t.test("Exports filtered participants as formula-safe CSV attachment", async () => {
    assert.equal(escapeCsvCell(`=CMD|'/C calc'!A0`), `"'=CMD|'/C calc'!A0"`);

    const vipTier = techfest.ticketCategories.find((c) => c.name.includes("VIP"));
    const csvRes = await fetch(
      `${baseUrl}/api/events/${techfest.id}/participants/export?search=Meenakshi&categoryId=${vipTier.id}`,
      { headers: { Authorization: `Bearer ${orgAToken}` } }
    );
    assert.equal(csvRes.status, 200);
    assert.match(csvRes.headers.get("content-type"), /text\/csv/);
    assert.match(csvRes.headers.get("content-disposition"), /techfest-2027-participants\.csv/);
    assert.equal(csvRes.headers.get("x-content-type-options"), "nosniff");

    const csvText = await csvRes.text();
    assert.ok(csvText.includes("Registration ID"));
    assert.ok(csvText.includes("Meenakshi Sundaram"));
    assert.ok(csvText.includes("meenakshi.s@labs.example.org"));
    assert.ok(csvText.includes("'=SUM(A1:A2)"));
    assert.ok(!csvText.includes("Aarav Kulkarni"));
  });
});
