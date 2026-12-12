const test = require("node:test");
const assert = require("node:assert/strict");
const { MongoMemoryServer } = require("mongodb-memory-server");
const mongoose = require("mongoose");
const app = require("../src/app");
const Event = require("../src/models/event.model");
const TicketCategory = require("../src/models/ticketCategory.model");
const { seedDemoOrganization } = require("../src/services/seed.service");
const {
  evaluateRegistrationAvailability,
  reserveTicketSeatAtomically,
} = require("../src/services/ticket.service");

let mongoServer;
let server;
let baseUrl;

test.before(async () => {
  process.env.JWT_SECRET = "test_secret_key_for_module6_tickets_verification";
  mongoServer = await MongoMemoryServer.create({
    binary: { version: process.env.MONGOMS_VERSION || "7.0.14" },
  });
  await mongoose.connect(mongoServer.getUri("eventcraft_module6_test"));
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

test("Module 6 Ticket Categories, Capacity Boundaries & Concurrent Seat Protection", async (t) => {
  let orgAToken = "";
  let orgBToken = "";
  let techfestEvent = null;

  await t.test("Authenticate seeded Org A and register Org B", async () => {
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
    techfestEvent = listBody.events.find((e) => e.slug === "techfest-2027");
    assert.ok(techfestEvent);
    assert.equal(techfestEvent.remainingSeats, 246);

    const formB = new FormData();
    formB.append("name", "Seat Guard Testers");
    formB.append("email", "ops@seatguard.in");
    formB.append("phone", "+91 98555 66778");
    formB.append("password", "SeatGuard#2027");
    formB.append("description", "Independent org testing ticket endpoints isolation.");
    const regB = await fetch(`${baseUrl}/api/auth/register`, { method: "POST", body: formB });
    assert.equal(regB.status, 201);
    orgBToken = (await regB.json()).token;
  });

  await t.test("PUT /api/events/:id/tickets blocks unauthenticated (401) and cross-org (403)", async () => {
    const payload = {
      maxCapacity: 250,
      registrationStartDate: "2026-12-01T00:00",
      registrationEndDate: "2027-02-17T23:59",
      ticketCategories: techfestEvent.ticketCategories,
    };

    const unauth = await fetch(`${baseUrl}/api/events/${techfestEvent.id}/tickets`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    assert.equal(unauth.status, 401);

    const crossOrg = await fetch(`${baseUrl}/api/events/${techfestEvent.id}/tickets`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgBToken}`,
      },
      body: JSON.stringify(payload),
    });
    assert.equal(crossOrg.status, 403);
  });

  await t.test("PUT /api/events/:id/tickets rejects invalid dates, duplicate names, and lowering below claimed counts (400)", async () => {
    const invertedDates = await fetch(`${baseUrl}/api/events/${techfestEvent.id}/tickets`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({
        maxCapacity: 250,
        registrationStartDate: "2027-02-18T10:00",
        registrationEndDate: "2027-02-10T10:00",
        ticketCategories: techfestEvent.ticketCategories,
      }),
    });
    assert.equal(invertedDates.status, 400);

    // Lowering maxCapacity below totalAlreadyClaimed (4) must fail
    const belowTotal = await fetch(`${baseUrl}/api/events/${techfestEvent.id}/tickets`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({
        maxCapacity: 2,
        registrationStartDate: techfestEvent.registrationStartDate,
        registrationEndDate: techfestEvent.registrationEndDate,
        ticketCategories: techfestEvent.ticketCategories,
      }),
    });
    assert.equal(belowTotal.status, 400);

    // Lowering tier limit below claimed count (Student Pass has 2 claimed) must fail
    const belowTier = await fetch(`${baseUrl}/api/events/${techfestEvent.id}/tickets`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({
        maxCapacity: 250,
        ticketCategories: techfestEvent.ticketCategories.map((c, idx) =>
          idx === 1 ? { ...c, quantity: 1 } : c
        ),
      }),
    });
    assert.equal(belowTier.status, 400);

    // Deleting a category with registeredCount > 0 must fail
    const deleteUsedTier = await fetch(`${baseUrl}/api/events/${techfestEvent.id}/tickets`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({
        maxCapacity: 250,
        ticketCategories: techfestEvent.ticketCategories.slice(1),
      }),
    });
    assert.equal(deleteUsedTier.status, 400);
  });

  await t.test("Owner adds a new ticket tier, adjusts capacity, reloads from DB, and removes the unused tier", async () => {
    const addRes = await fetch(`${baseUrl}/api/events/${techfestEvent.id}/tickets`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({
        maxCapacity: 300,
        registrationStartDate: "2026-12-01T00:00",
        registrationEndDate: "2027-02-17T23:59",
        ticketCategories: [
          ...techfestEvent.ticketCategories,
          { id: "new_1", name: "Community Volunteer", description: "Event crew pass", quantity: 20 },
        ],
      }),
    });
    const addBody = await addRes.json();
    assert.equal(addRes.status, 200);
    assert.equal(addBody.event.maxCapacity, 300);
    assert.equal(addBody.event.remainingSeats, 296);
    assert.equal(addBody.event.ticketCategories.length, 4);

    // Remove the freshly created (0 registered) tier cleanly & restore 250 cap
    const cleanRes = await fetch(`${baseUrl}/api/events/${techfestEvent.id}/tickets`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({
        maxCapacity: 250,
        registrationStartDate: "2026-12-01T00:00",
        registrationEndDate: "2027-02-17T23:59",
        ticketCategories: addBody.event.ticketCategories.slice(0, 3),
      }),
    });
    const cleanBody = await cleanRes.json();
    assert.equal(cleanRes.status, 200);
    assert.equal(cleanBody.event.ticketCategories.length, 3);
    assert.equal(cleanBody.event.maxCapacity, 250);
  });

  await t.test("POST /api/events/:id/tickets/sync enforces ownership and repairs drifted claimed counts", async () => {
    const unauth = await fetch(`${baseUrl}/api/events/${techfestEvent.id}/tickets/sync`, {
      method: "POST",
    });
    assert.equal(unauth.status, 401);

    const crossOrg = await fetch(`${baseUrl}/api/events/${techfestEvent.id}/tickets/sync`, {
      method: "POST",
      headers: { Authorization: `Bearer ${orgBToken}` },
    });
    assert.equal(crossOrg.status, 403);

    // Simulate drifted seat counters (e.g., manual DB cleanup or aborted write)
    await Event.updateOne({ _id: techfestEvent.id }, { $set: { claimedCount: 192 } });
    await TicketCategory.updateOne(
      { _id: techfestEvent.ticketCategories[0].id },
      { $set: { registeredCount: 84 } }
    );

    const syncRes = await fetch(`${baseUrl}/api/events/${techfestEvent.id}/tickets/sync`, {
      method: "POST",
      headers: { Authorization: `Bearer ${orgAToken}` },
    });
    const syncBody = await syncRes.json();
    assert.equal(syncRes.status, 200);
    assert.equal(syncBody.event.claimedSeats, 4);
    assert.equal(syncBody.event.remainingSeats, 246);
    assert.equal(syncBody.event.ticketCategories[0].registeredCount, 1);

    const refreshedEvent = await Event.findById(techfestEvent.id).lean();
    assert.equal(refreshedEvent.claimedCount, 4);
  });

  await t.test("Boundary & concurrency guards stop registration before start, after end, on sold-out tier, and on event maxCapacity race", async () => {
    // Create an isolated published event with 2 remaining seats across 2 tiers
    const createRes = await fetch(`${baseUrl}/api/events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({
        name: "Capacity Race Summit",
        description: "Isolated test event validating exact window boundaries and atomic concurrent reservations.",
        category: "Workshop",
        date: "2027-09-10",
        mode: "online",
        meetingLink: "https://meet.northstarforum.in/race",
        contactEmail: "race@northstarforum.in",
        maxCapacity: 2,
        registrationStartDate: "2027-01-01T09:00",
        registrationEndDate: "2027-09-09T23:59",
        ticketCategories: [
          { name: "Tier Alpha", description: "Max 2 in tier", quantity: 2 },
          { name: "Tier Beta", description: "Max 2 in tier", quantity: 2 },
        ],
      }),
    });
    assert.equal(createRes.status, 201);
    const raceEvent = (await createRes.json()).event;
    await Event.updateOne({ _id: raceEvent.id }, { $set: { status: "published" } });
    const dbEvent = await Event.findById(raceEvent.id);
    const dbTiers = await TicketCategory.find({ eventId: dbEvent._id }).sort({ order: 1 });

    // Before start date -> blocked
    const beforeCheck = evaluateRegistrationAvailability(
      dbEvent,
      dbTiers,
      new Date("2026-12-15T12:00:00Z")
    );
    assert.equal(beforeCheck.isRegistrationOpen, false);
    assert.equal(beforeCheck.closedReason, "before_start");

    // After end date -> blocked
    const afterCheck = evaluateRegistrationAvailability(
      dbEvent,
      dbTiers,
      new Date("2027-09-12T12:00:00Z")
    );
    assert.equal(afterCheck.isRegistrationOpen, false);
    assert.equal(afterCheck.closedReason, "ended");

    // Within open window: fire 6 parallel reservation attempts across tiers while maxCapacity is 2
    const activeTime = new Date("2027-05-01T12:00:00Z");
    const attempts = await Promise.all([
      reserveTicketSeatAtomically({ event: dbEvent, ticketCategoryId: dbTiers[0]._id, now: activeTime }),
      reserveTicketSeatAtomically({ event: dbEvent, ticketCategoryId: dbTiers[0]._id, now: activeTime }),
      reserveTicketSeatAtomically({ event: dbEvent, ticketCategoryId: dbTiers[0]._id, now: activeTime }),
      reserveTicketSeatAtomically({ event: dbEvent, ticketCategoryId: dbTiers[1]._id, now: activeTime }),
      reserveTicketSeatAtomically({ event: dbEvent, ticketCategoryId: dbTiers[1]._id, now: activeTime }),
      reserveTicketSeatAtomically({ event: dbEvent, ticketCategoryId: dbTiers[1]._id, now: activeTime }),
    ]);

    const successes = attempts.filter((r) => r.ok);
    const failures = attempts.filter((r) => !r.ok);
    assert.equal(successes.length, 2, "Exactly 2 seats may succeed under concurrent maxCapacity=2 race");
    assert.equal(failures.length, 4);

    // One more attempt after full -> rejected cleanly
    const postFull = await reserveTicketSeatAtomically({
      event: dbEvent,
      ticketCategoryId: dbTiers[1]._id,
      now: activeTime,
    });
    assert.equal(postFull.ok, false);
    assert.equal(postFull.code, "SOLD_OUT");
  });
});
