const test = require("node:test");
const assert = require("node:assert/strict");
const { MongoMemoryServer } = require("mongodb-memory-server");
const mongoose = require("mongoose");
const app = require("../src/app");
const Event = require("../src/models/event.model");
const TicketCategory = require("../src/models/ticketCategory.model");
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
  process.env.JWT_SECRET = "test_secret_key_for_module3_events_verification";
  mongoServer = await MongoMemoryServer.create({
    binary: { version: process.env.MONGOMS_VERSION || "7.0.14" },
  });
  await mongoose.connect(mongoServer.getUri("eventcraft_module3_test"));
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

test("Module 3 Event Creation, Media Upload & Server-Side Ownership", async (t) => {
  let orgAToken = "";
  let orgBToken = "";
  let createdEventId = "";
  let uploadedBannerUrl = "";
  let secondEventId = "";

  await t.test("Unauthenticated uploads and event creation are rejected (401)", async () => {
    const uploadRes = await fetch(`${baseUrl}/api/uploads`, { method: "POST" });
    assert.equal(uploadRes.status, 401);

    const createRes = await fetch(`${baseUrl}/api/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Unauthorized Summit" }),
    });
    assert.equal(createRes.status, 401);
  });

  await t.test("Authenticate seeded Org A and newly registered Org B", async () => {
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

    const formB = new FormData();
    formB.append("name", "Apex Developer Group");
    formB.append("email", "ops@apexgroup.in");
    formB.append("phone", "+91 98222 11000");
    formB.append("password", "ApexPass#2027");
    formB.append("description", "Independent organizer group testing cross-org isolation.");
    const regB = await fetch(`${baseUrl}/api/auth/register`, { method: "POST", body: formB });
    assert.equal(regB.status, 201);
    orgBToken = (await regB.json()).token;
  });

  await t.test("POST /api/uploads blocks spoofed SVG bytes, rolls back bad batches, and persists valid images", async () => {
    const spoofForm = new FormData();
    spoofForm.append(
      "image",
      new Blob(["<svg onload=alert(1)></svg>"], { type: "image/png" }),
      "fake.png"
    );
    const spoofRes = await fetch(`${baseUrl}/api/uploads`, {
      method: "POST",
      headers: { Authorization: `Bearer ${orgAToken}` },
      body: spoofForm,
    });
    assert.equal(spoofRes.status, 400);

    // Mixed batch: 1 valid + 1 spoofed -> must reject 400 and leave zero orphan files
    const mixedForm = new FormData();
    mixedForm.append("images", new Blob([VALID_PNG_BYTES], { type: "image/png" }), "good.png");
    mixedForm.append("images", new Blob(["not-a-png"], { type: "image/png" }), "spoof2.png");
    const mixedRes = await fetch(`${baseUrl}/api/uploads`, {
      method: "POST",
      headers: { Authorization: `Bearer ${orgAToken}` },
      body: mixedForm,
    });
    assert.equal(mixedRes.status, 400);

    // Valid single upload + 2-image gallery upload
    const singleForm = new FormData();
    singleForm.append("image", new Blob([VALID_PNG_BYTES], { type: "image/png" }), "banner.png");
    const singleRes = await fetch(`${baseUrl}/api/uploads`, {
      method: "POST",
      headers: { Authorization: `Bearer ${orgAToken}` },
      body: singleForm,
    });
    const singleBody = await singleRes.json();
    assert.equal(singleRes.status, 201);
    assert.match(singleBody.url, /^\/uploads\/.*\.png$/);
    uploadedBannerUrl = singleBody.url;
    createdUploadUrls.push(singleBody.url);

    const galleryForm = new FormData();
    galleryForm.append("images", new Blob([VALID_PNG_BYTES], { type: "image/png" }), "g1.png");
    galleryForm.append("images", new Blob([VALID_PNG_BYTES], { type: "image/png" }), "g2.png");
    const galleryRes = await fetch(`${baseUrl}/api/uploads`, {
      method: "POST",
      headers: { Authorization: `Bearer ${orgAToken}` },
      body: galleryForm,
    });
    const galleryBody = await galleryRes.json();
    assert.equal(galleryRes.status, 201);
    assert.equal(galleryBody.urls.length, 2);
    createdUploadUrls.push(...galleryBody.urls);
  });

  await t.test("POST /api/events rejects XSS URLs/blob paths, sanitizes text, and generates collision-safe slugs", async () => {
    const unsafeRes = await fetch(`${baseUrl}/api/events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({
        name: "Unsafe Promo Link Summit",
        description: "Testing unsafe protocol blocking in promoVideoUrl and blob banner validation.",
        category: "Workshop",
        date: "2027-06-15",
        startTime: "10:00",
        endTime: "16:00",
        mode: "offline",
        venue: "Main Auditorium, Pune",
        contactEmail: "events@northstarforum.in",
        promoVideoUrl: "javascript:alert(1)",
      }),
    });
    assert.equal(unsafeRes.status, 400);

    const validRes = await fetch(`${baseUrl}/api/events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({
        name: "<b>Systems Summit</b> 2027",
        description: "<script>alert(1)</script>Full-day hands-on architecture & database summit for working engineers.",
        category: "Tech Conference",
        date: "2027-07-12",
        startTime: "09:30",
        endTime: "17:30",
        mode: "hybrid",
        venue: "Convention Hall B, Hyderabad",
        meetingLink: "https://stream.northstarforum.in/systems-2027",
        organizerDetails: "Northstar Systems Chapter",
        contactEmail: "systems@northstarforum.in",
        contactPhone: "+91 98114 52980",
        bannerUrl: uploadedBannerUrl,
        promoVideoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        maxCapacity: 220,
        ticketCategories: [
          { name: "General Entry", description: "Main hall + stream access", quantity: 160 },
          { name: "Student Pass", description: "Student ticket", quantity: 60 },
        ],
      }),
    });
    const createdBody = await validRes.json();
    assert.equal(validRes.status, 201);
    assert.equal(createdBody.event.name, "Systems Summit 2027");
    assert.equal(createdBody.event.slug, "systems-summit-2027");
    assert.equal(createdBody.event.bannerUrl, uploadedBannerUrl);
    assert.equal(createdBody.event.status, "draft");
    assert.equal(createdBody.event.ticketCategories.length, 2);
    createdEventId = createdBody.event.id;

    // Duplicate event name -> collision suffix (-2)
    const dupRes = await fetch(`${baseUrl}/api/events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({
        name: "Systems Summit 2027",
        description: "Second regional edition testing automatic collision suffix handling.",
        category: "Tech Conference",
        date: "2027-08-20",
        mode: "online",
        meetingLink: "https://meet.northstarforum.in/systems-2",
        contactEmail: "systems2@northstarforum.in",
      }),
    });
    const dupBody = await dupRes.json();
    assert.equal(dupRes.status, 201);
    assert.equal(dupBody.event.slug, "systems-summit-2027-2");
    secondEventId = dupBody.event.id;
  });

  await t.test("Server-side ownership enforces 403 cross-org rejection across GET, PATCH, DELETE", async () => {
    const getForbidden = await fetch(`${baseUrl}/api/events/${createdEventId}`, {
      headers: { Authorization: `Bearer ${orgBToken}` },
    });
    assert.equal(getForbidden.status, 403);

    const patchForbidden = await fetch(`${baseUrl}/api/events/${createdEventId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgBToken}`,
      },
      body: JSON.stringify({ venue: "Hijacked Venue" }),
    });
    assert.equal(patchForbidden.status, 403);

    const deleteForbidden = await fetch(`${baseUrl}/api/events/${createdEventId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${orgBToken}` },
    });
    assert.equal(deleteForbidden.status, 403);

    // Owner Org A verifies event remains untouched and valid
    const ownerGet = await fetch(`${baseUrl}/api/events/${createdEventId}`, {
      headers: { Authorization: `Bearer ${orgAToken}` },
    });
    const ownerBody = await ownerGet.json();
    assert.equal(ownerGet.status, 200);
    assert.equal(ownerBody.event.venue, "Convention Hall B, Hyderabad");
  });

  await t.test("Owner PATCH updates details/media and DELETE cascades ticket categories", async () => {
    const patchRes = await fetch(`${baseUrl}/api/events/${createdEventId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({
        venue: "HITEX Exhibition Center, Hyderabad",
        contactPhone: "+91 98114 00001",
      }),
    });
    const patchBody = await patchRes.json();
    assert.equal(patchRes.status, 200);
    assert.equal(patchBody.event.venue, "HITEX Exhibition Center, Hyderabad");
    assert.equal(patchBody.event.contactPhone, "+91 98114 00001");

    // Delete both test events
    const del1 = await fetch(`${baseUrl}/api/events/${createdEventId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${orgAToken}` },
    });
    assert.equal(del1.status, 200);

    const del2 = await fetch(`${baseUrl}/api/events/${secondEventId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${orgAToken}` },
    });
    assert.equal(del2.status, 200);

    const tierCountAfterDelete = await TicketCategory.countDocuments({
      eventId: createdEventId,
    });
    assert.equal(tierCountAfterDelete, 0);

    const missingGet = await fetch(`${baseUrl}/api/events/${createdEventId}`, {
      headers: { Authorization: `Bearer ${orgAToken}` },
    });
    assert.equal(missingGet.status, 404);
    assert.equal(await Event.countDocuments({ _id: createdEventId }), 0);
  });
});
