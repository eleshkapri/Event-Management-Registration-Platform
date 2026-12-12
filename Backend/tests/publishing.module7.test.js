const test = require("node:test");
const assert = require("node:assert/strict");
const { MongoMemoryServer } = require("mongodb-memory-server");
const mongoose = require("mongoose");
const app = require("../src/app");
const Event = require("../src/models/event.model");
const { seedDemoOrganization } = require("../src/services/seed.service");

let mongoServer;
let server;
let baseUrl;

test.before(async () => {
  process.env.JWT_SECRET = "test_secret_key_for_module7_publishing_verification";
  mongoServer = await MongoMemoryServer.create({
    binary: { version: process.env.MONGOMS_VERSION || "7.0.14" },
  });
  await mongoose.connect(mongoServer.getUri("eventcraft_module7_test"));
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

test("Module 7 Event Publishing Lifecycle & Public Link Access Control", async (t) => {
  let orgAToken = "";
  let orgBToken = "";
  let draftEvent = null;

  await t.test("Authenticate seeded Org A, create a draft event, and register Org B", async () => {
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

    const createRes = await fetch(`${baseUrl}/api/events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({
        name: "Public Launch Summit 2027",
        description: "End-to-end launch verification event testing draft privacy, publish transitions, and public URL projection.",
        category: "Tech Conference",
        date: "2027-10-12",
        startTime: "10:00",
        endTime: "17:00",
        mode: "online",
        meetingLink: "https://meet.northstarforum.in/launch-2027",
        contactEmail: "launch@northstarforum.in",
        maxCapacity: 50,
        registrationStartDate: "2026-12-01T00:00",
        registrationEndDate: "2027-10-11T23:59",
        ticketCategories: [{ name: "Free Entry", description: "Full access pass", quantity: 50 }],
      }),
    });
    assert.equal(createRes.status, 201);
    draftEvent = (await createRes.json()).event;
    assert.equal(draftEvent.status, "draft");

    const formB = new FormData();
    formB.append("name", "External Observer Org");
    formB.append("email", "ops@observer.in");
    formB.append("phone", "+91 98666 77889");
    formB.append("password", "Observer#2027");
    formB.append("description", "External org testing status transition isolation.");
    const regB = await fetch(`${baseUrl}/api/auth/register`, { method: "POST", body: formB });
    assert.equal(regB.status, 201);
    orgBToken = (await regB.json()).token;
  });

  await t.test("PATCH /api/events/:id/status rejects unauthenticated (401), cross-org (403), and admin-only takedown (400)", async () => {
    const unauth = await fetch(`${baseUrl}/api/events/${draftEvent.id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "published" }),
    });
    assert.equal(unauth.status, 401);

    const crossOrg = await fetch(`${baseUrl}/api/events/${draftEvent.id}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgBToken}`,
      },
      body: JSON.stringify({ status: "published" }),
    });
    assert.equal(crossOrg.status, 403);

    const selfTakedown = await fetch(`${baseUrl}/api/events/${draftEvent.id}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({ status: "takedown" }),
    });
    assert.equal(selfTakedown.status, 400);
  });

  await t.test("Draft events return 404 to anonymous visitors and Org B, but allow owner preview", async () => {
    const anonDraft = await fetch(`${baseUrl}/api/public/events/${draftEvent.slug}`);
    assert.equal(anonDraft.status, 404);

    const orgBDraft = await fetch(`${baseUrl}/api/public/events/${draftEvent.slug}`, {
      headers: { Authorization: `Bearer ${orgBToken}` },
    });
    assert.equal(orgBDraft.status, 404);

    const ownerPreview = await fetch(`${baseUrl}/api/public/events/${draftEvent.slug}`, {
      headers: { Authorization: `Bearer ${orgAToken}` },
    });
    const ownerBody = await ownerPreview.json();
    assert.equal(ownerPreview.status, 200);
    assert.equal(ownerBody.event.isOwnerDraftPreview, true);
    assert.equal(ownerBody.event.isRegistrationOpen, false);
  });

  await t.test("Publishing exposes sanitized public payload anonymously; closing/cancelling disables registration; unpublishing hides page", async () => {
    const pubRes = await fetch(`${baseUrl}/api/events/${draftEvent.id}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({ status: "published" }),
    });
    assert.equal(pubRes.status, 200);

    const anonPub = await fetch(`${baseUrl}/api/public/events/${draftEvent.slug}`);
    const pubBody = await anonPub.json();
    assert.equal(anonPub.status, 200);
    assert.equal(pubBody.event.status, "published");
    assert.equal(pubBody.event.isRegistrationOpen, true);
    assert.equal(pubBody.event.remainingSeats, 50);
    assert.equal(pubBody.event.organization.password, undefined);
    assert.equal(pubBody.event.organization.email, undefined);
    assert.equal(pubBody.event.organization.name, "Northstar Engineering Forum");

    // Close registrations -> page remains viewable (200) but registration locked
    const closeRes = await fetch(`${baseUrl}/api/events/${draftEvent.id}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({ status: "closed" }),
    });
    assert.equal(closeRes.status, 200);

    const anonClosed = await fetch(`${baseUrl}/api/public/events/${draftEvent.slug}`);
    const closedBody = await anonClosed.json();
    assert.equal(anonClosed.status, 200);
    assert.equal(closedBody.event.status, "closed");
    assert.equal(closedBody.event.isRegistrationOpen, false);
    assert.equal(closedBody.event.closedReason, "closed");
    assert.equal(closedBody.event.meetingLink, "");

    // Cancel event -> page shows cancelled notice and locks registration
    const cancelRes = await fetch(`${baseUrl}/api/events/${draftEvent.id}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({ status: "cancelled" }),
    });
    assert.equal(cancelRes.status, 200);

    const anonCancelled = await fetch(`${baseUrl}/api/public/events/${draftEvent.slug}`);
    const cancelledBody = await anonCancelled.json();
    assert.equal(anonCancelled.status, 200);
    assert.equal(cancelledBody.event.closedReason, "cancelled");
    assert.equal(cancelledBody.event.isRegistrationOpen, false);

    // Unpublish back to draft -> anonymous visit returns 404 immediately
    const unpubRes = await fetch(`${baseUrl}/api/events/${draftEvent.id}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({ status: "draft" }),
    });
    assert.equal(unpubRes.status, 200);

    const anonHidden = await fetch(`${baseUrl}/api/public/events/${draftEvent.slug}`);
    assert.equal(anonHidden.status, 404);

    // Takedown event cannot be re-published by org
    await Event.updateOne({ _id: draftEvent.id }, { $set: { status: "takedown" } });
    const restoreTakedown = await fetch(`${baseUrl}/api/events/${draftEvent.id}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({ status: "published" }),
    });
    assert.equal(restoreTakedown.status, 403);
  });

  await t.test("GET /api/public/events separates live (open now), upcoming (coming soon), and past events without leaking draft or takedown records", async () => {
    const dirRes = await fetch(`${baseUrl}/api/public/events`);
    const dirBody = await dirRes.json();
    assert.equal(dirRes.status, 200);
    assert.equal(dirBody.filter, "all");
    assert.equal(dirBody.counts.live, 2);
    assert.equal(dirBody.counts.upcoming, 1);
    assert.equal(dirBody.counts.past, 1);

    const techfest = dirBody.events.find((e) => e.slug === "techfest-2027");
    const cloudForum = dirBody.events.find((e) => e.slug === "cloud-api-forum-2027");
    const upcomingSummit = dirBody.events.find((e) => e.slug === "observability-devops-summit-2027");
    const bootcamp = dirBody.events.find((e) => e.slug === "mongodb-api-bootcamp-2026");

    assert.ok(techfest && techfest.isLive === true && techfest.isUpcoming === false);
    assert.ok(cloudForum && cloudForum.isLive === true && cloudForum.isUpcoming === false);
    assert.equal(cloudForum.maxCapacity, 81);
    assert.equal(cloudForum.remainingSeats, 81);
    assert.equal(cloudForum.meetingLink, undefined);

    assert.ok(upcomingSummit && upcomingSummit.isUpcoming === true && upcomingSummit.isLive === false);
    assert.equal(upcomingSummit.isRegistrationOpen, false);
    assert.equal(upcomingSummit.closedReason, "before_start");
    assert.match(upcomingSummit.closedMessage, /coming soon/i);

    assert.ok(bootcamp && bootcamp.isPast === true && bootcamp.isLive === false);
    assert.equal(dirBody.events.some((e) => e.slug === draftEvent.slug), false);
    assert.equal(dirBody.events.some((e) => e.slug === "web-accessibility-workshop-2027"), false);

    const liveRes = await fetch(`${baseUrl}/api/public/events?filter=live`);
    const liveBody = await liveRes.json();
    assert.equal(liveRes.status, 200);
    assert.equal(liveBody.filter, "live");
    assert.equal(liveBody.events.length, 2);
    assert.equal(liveBody.events.some((e) => e.slug === "observability-devops-summit-2027"), false);

    const pastRes = await fetch(`${baseUrl}/api/public/events?filter=past`);
    const pastBody = await pastRes.json();
    assert.equal(pastRes.status, 200);
    assert.equal(pastBody.filter, "past");
    assert.ok(pastBody.events.some((e) => e.slug === "mongodb-api-bootcamp-2026" && e.isPast));

    const upcomingRes = await fetch(`${baseUrl}/api/public/events?filter=upcoming`);
    const upcomingBody = await upcomingRes.json();
    assert.equal(upcomingRes.status, 200);
    assert.equal(upcomingBody.events.length, 1);
    assert.equal(upcomingBody.events[0].slug, "observability-devops-summit-2027");
    assert.equal(upcomingBody.events[0].isUpcoming, true);
  });
});
