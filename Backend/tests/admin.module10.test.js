const test = require("node:test");
const assert = require("node:assert/strict");
const { MongoMemoryServer } = require("mongodb-memory-server");
const mongoose = require("mongoose");
const app = require("../src/app");
const { seedDemoOrganization } = require("../src/services/seed.service");

let mongoServer;
let server;
let baseUrl;

test.before(async () => {
  process.env.JWT_SECRET = "test_secret_key_for_module10_admin_verification";
  process.env.EMAIL_TRANSPORT = "json";
  process.env.ADMIN_EMAIL = "admin@eventcraft.in";
  process.env.ADMIN_PASSWORD = "AdminCraft@2027";
  mongoServer = await MongoMemoryServer.create({
    binary: { version: process.env.MONGOMS_VERSION || "7.0.14" },
  });
  await mongoose.connect(mongoServer.getUri("eventcraft_module10_test"));
  await seedDemoOrganization();
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  delete process.env.EMAIL_TRANSPORT;
  delete process.env.ADMIN_EMAIL;
  delete process.env.ADMIN_PASSWORD;
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
  if (server) await new Promise((resolve) => server.close(resolve));
});

test("Module 10 Platform Admin Portal: Auth, RBAC, Org Suspension, and Event Takedown Moderation", async (t) => {
  let orgAToken = "";
  let orgBToken = "";
  let orgBId = "";
  let adminToken = "";
  let adminId = "";
  let orgBEvent = null;
  let orgBRegId = "";

  await t.test("Sets up Org A, Org B, a published Org B event, and an attendee ticket", async () => {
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

    const regB = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Beta Collective India",
        email: "beta@tenant.test",
        phone: "+91 98100 22334",
        password: "BetaPassword@2027",
        description: "Independent tenant organization used to verify Module 10 governance controls.",
      }),
    });
    assert.equal(regB.status, 201);
    const regBBody = await regB.json();
    orgBToken = regBBody.token;
    orgBId = regBBody.organization.id;

    const createEvRes = await fetch(`${baseUrl}/api/events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgBToken}`,
      },
      body: JSON.stringify({
        name: "Beta Cloud Architecture Forum",
        description:
          "Hands-on technical summit exploring distributed databases and tenant isolation guarantees.",
        category: "Tech Conference",
        date: "2027-07-18",
        startTime: "10:00",
        endTime: "17:00",
        mode: "offline",
        venue: "Bengaluru Engineering Hall",
        contactEmail: "events@tenant.test",
        maxCapacity: 80,
        ticketCategories: [
          { name: "Standard Entry", description: "Full conference access", quantity: 80 },
        ],
      }),
    });
    assert.equal(createEvRes.status, 201);
    const createdBody = await createEvRes.json();
    orgBEvent = createdBody.event;

    const publishRes = await fetch(`${baseUrl}/api/events/${orgBEvent.id}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgBToken}`,
      },
      body: JSON.stringify({ status: "published" }),
    });
    assert.equal(publishRes.status, 200);

    const publicRes = await fetch(`${baseUrl}/api/public/events/${orgBEvent.slug}`);
    assert.equal(publicRes.status, 200);
    const publicBody = await publicRes.json();
    const tierId = publicBody.event.ticketCategories[0].id;

    const submittedData = {
      "Full Name": "Arjun Nair",
      "Email Address": "arjun.nair@attendee.test",
      "Phone Number": "+91 98222 11223",
    };
    for (const f of publicBody.event.formFields || []) {
      if (f.required && !submittedData[f.label]) {
        submittedData[f.label] = f.options?.[0] || "Engineering";
      }
    }

    const regAttendeeRes = await fetch(`${baseUrl}/api/public/events/${orgBEvent.slug}/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticketCategoryId: tierId, submittedData }),
    });
    assert.equal(regAttendeeRes.status, 201);
    orgBRegId = (await regAttendeeRes.json()).confirmation.registrationId;
    assert.ok(orgBRegId.startsWith("EVT-"));
  });

  await t.test("Enforces strict RBAC on admin login and all /api/admin endpoints", async () => {
    const orgAsAdminLogin = await fetch(`${baseUrl}/api/admin/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "hello@northstarforum.in",
        password: "Northstar@2027",
      }),
    });
    assert.equal(orgAsAdminLogin.status, 403);

    const badPassLogin = await fetch(`${baseUrl}/api/admin/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "admin@eventcraft.in",
        password: "WrongPassword@123",
      }),
    });
    assert.equal(badPassLogin.status, 401);

    const adminLoginRes = await fetch(`${baseUrl}/api/admin/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "admin@eventcraft.in",
        password: "AdminCraft@2027",
      }),
    });
    assert.equal(adminLoginRes.status, 200);
    const adminBody = await adminLoginRes.json();
    adminToken = adminBody.token;
    adminId = adminBody.organization.id;
    assert.equal(adminBody.organization.role, "admin");

    for (const [method, path, body] of [
      ["GET", "/api/admin/overview", null],
      ["PATCH", `/api/admin/organizations/${orgBId}/status`, { isActive: false }],
      ["PATCH", `/api/admin/events/${orgBEvent.id}/status`, { status: "takedown" }],
    ]) {
      const noAuth = await fetch(`${baseUrl}${path}`, {
        method,
        headers: body ? { "Content-Type": "application/json" } : {},
        body: body ? JSON.stringify(body) : undefined,
      });
      assert.equal(noAuth.status, 401);

      const nonAdmin = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${orgAToken}`,
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      assert.equal(nonAdmin.status, 403);
    }
  });

  await t.test("Returns platform-wide stats, organizations, events, and real totalRegistrations", async () => {
    const res = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(res.status, 200);
    const data = await res.json();

    assert.equal(data.stats.totalOrganizations, 2);
    assert.equal(data.stats.activeOrganizations, 2);
    assert.ok(data.stats.totalEvents >= 4);
    assert.ok(data.stats.totalRegistrations >= 175);
    assert.ok(data.organizations.some((o) => o.email === "hello@northstarforum.in"));
    assert.ok(data.organizations.some((o) => o.email === "beta@tenant.test" && o.registrationCount === 1));
    assert.ok(data.organizations.every((o) => o.role !== "admin"));
    assert.ok(data.events.some((e) => e.slug === orgBEvent.slug));
  });

  await t.test("Deactivating an organization blocks auth/login/public pages and reactivating restores them", async () => {
    const selfToggle = await fetch(`${baseUrl}/api/admin/organizations/${adminId}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ isActive: false }),
    });
    assert.equal(selfToggle.status, 400);

    const suspendRes = await fetch(`${baseUrl}/api/admin/organizations/${orgBId}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ isActive: false }),
    });
    assert.equal(suspendRes.status, 200);
    assert.equal((await suspendRes.json()).organization.isActive, false);

    const orgBMe = await fetch(`${baseUrl}/api/auth/get-me`, {
      headers: { Authorization: `Bearer ${orgBToken}` },
    });
    assert.equal(orgBMe.status, 403);

    const orgBLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "beta@tenant.test",
        password: "BetaPassword@2027",
      }),
    });
    assert.equal(orgBLogin.status, 403);

    const publicSuspended = await fetch(`${baseUrl}/api/public/events/${orgBEvent.slug}`);
    assert.equal(publicSuspended.status, 404);

    const restoreRes = await fetch(`${baseUrl}/api/admin/organizations/${orgBId}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ isActive: true }),
    });
    assert.equal(restoreRes.status, 200);
    assert.equal((await restoreRes.json()).organization.isActive, true);

    const orgBMeAfter = await fetch(`${baseUrl}/api/auth/get-me`, {
      headers: { Authorization: `Bearer ${orgBToken}` },
    });
    assert.equal(orgBMeAfter.status, 200);

    const publicRestored = await fetch(`${baseUrl}/api/public/events/${orgBEvent.slug}`);
    assert.equal(publicRestored.status, 200);
  });

  await t.test("Taking down an event hides public/ticket routes and prevents owner republishing until admin restores", async () => {
    const ticketBefore = await fetch(`${baseUrl}/api/public/tickets/${orgBRegId}`);
    assert.equal(ticketBefore.status, 200);

    const takedownRes = await fetch(`${baseUrl}/api/admin/events/${orgBEvent.id}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ status: "takedown" }),
    });
    assert.equal(takedownRes.status, 200);
    assert.equal((await takedownRes.json()).event.status, "takedown");

    const publicTakenDown = await fetch(`${baseUrl}/api/public/events/${orgBEvent.slug}`);
    assert.equal(publicTakenDown.status, 404);

    const ticketTakenDown = await fetch(`${baseUrl}/api/public/tickets/${orgBRegId}`);
    assert.equal(ticketTakenDown.status, 404);

    const ownerBypassAttempt = await fetch(`${baseUrl}/api/events/${orgBEvent.id}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgBToken}`,
      },
      body: JSON.stringify({ status: "published" }),
    });
    assert.equal(ownerBypassAttempt.status, 403);

    const adminRestoreEv = await fetch(`${baseUrl}/api/admin/events/${orgBEvent.id}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ status: "published" }),
    });
    assert.equal(adminRestoreEv.status, 200);

    const publicBack = await fetch(`${baseUrl}/api/public/events/${orgBEvent.slug}`);
    assert.equal(publicBack.status, 200);
  });
});
