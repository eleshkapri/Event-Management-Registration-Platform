const test = require("node:test");
const assert = require("node:assert/strict");
const { MongoMemoryServer } = require("mongodb-memory-server");
const mongoose = require("mongoose");
const app = require("../src/app");
const Organization = require("../src/models/organization.model");
const { seedDemoOrganization } = require("../src/services/seed.service");

let mongoServer;
let server;
let baseUrl;

test.before(async () => {
  process.env.JWT_SECRET = "test_secret_key_for_module2_dashboard_verification";
  mongoServer = await MongoMemoryServer.create({
    binary: { version: process.env.MONGOMS_VERSION || "7.0.14" },
  });
  await mongoose.connect(mongoServer.getUri("eventcraft_module2_test"));
  await seedDemoOrganization();
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
  if (server) await new Promise((resolve) => server.close(resolve));
});

test("Module 2 Organization Dashboard API & Cross-Org Isolation", async (t) => {
  let orgAToken = "";
  let orgAId = "";
  let orgBToken = "";

  await t.test("GET /api/dashboard/summary rejects unauthenticated requests (401)", async () => {
    const res = await fetch(`${baseUrl}/api/dashboard/summary`);
    assert.equal(res.status, 401);
  });

  await t.test("Seeded Org A sees its exact org-scoped KPI metrics, events, and recent registrations", async () => {
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "hello@northstarforum.in",
        password: "Northstar@2027",
      }),
    });
    const loginData = await loginRes.json();
    assert.equal(loginRes.status, 200);
    orgAToken = loginData.token;
    orgAId = loginData.organization.id;

    const dashRes = await fetch(`${baseUrl}/api/dashboard/summary`, {
      headers: { Authorization: `Bearer ${orgAToken}` },
    });
    const body = await dashRes.json();
    assert.equal(dashRes.status, 200);
    assert.equal(body.stats.totalEvents, 3);
    assert.equal(body.stats.activeEvents, 1);
    assert.equal(body.stats.totalRegistrations, 254);
    assert.equal(body.events.length, 3);
    assert.equal(body.recentRegistrations.length, 5);
    assert.equal(body.recentRegistrations[0].registrationId, "EVT-2027-8F4A2C");
  });

  await t.test("Newly registered Org B sees 0 stats, 0 events, and cannot spoof Org A via query params", async () => {
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Isolated Tech Org B",
        email: "owner@orgb.io",
        phone: "+91 98111 00002",
        password: "OrgB#Password2027",
        description: "Independent org testing multi-tenant isolation guarantees.",
      }),
    });
    const regData = await regRes.json();
    assert.equal(regRes.status, 201);
    orgBToken = regData.token;
    assert.notEqual(regData.organization.id, orgAId);

    const dashRes = await fetch(`${baseUrl}/api/dashboard/summary?organizationId=${orgAId}`, {
      headers: { Authorization: `Bearer ${orgBToken}` },
    });
    const body = await dashRes.json();
    assert.equal(dashRes.status, 200);
    assert.equal(body.stats.totalEvents, 0);
    assert.equal(body.stats.activeEvents, 0);
    assert.equal(body.stats.totalRegistrations, 0);
    assert.deepEqual(body.events, []);
    assert.deepEqual(body.recentRegistrations, []);
    assert.equal(await Organization.countDocuments({ role: "org" }), 2);
  });
});
