const test = require("node:test");
const assert = require("node:assert/strict");
const { MongoMemoryServer } = require("mongodb-memory-server");
const mongoose = require("mongoose");
const app = require("../src/app");
const Event = require("../src/models/event.model");
const Registration = require("../src/models/registration.model");
const {
  buildConfirmationEmailContent,
  createEmailTransporter,
  escapeHtml,
  formatReadableSchedule,
  getConfirmationEmailHtml,
  getOAuth2Credentials,
  isPublicRoutableHttpUrl,
  normalizeSmtpPassword,
  resolveSenderAddress,
  sanitizeHttpHref,
  sendEmail,
  sendRegistrationConfirmationEmail,
} = require("../src/services/email.service");
const { seedDemoOrganization } = require("../src/services/seed.service");

let mongoServer;
let server;
let baseUrl;

test.before(async () => {
  process.env.JWT_SECRET = "test_secret_key_for_module8_registration_verification";
  process.env.EMAIL_TRANSPORT = "json";
  mongoServer = await MongoMemoryServer.create({
    binary: { version: process.env.MONGOMS_VERSION || "7.0.14" },
  });
  await mongoose.connect(mongoServer.getUri("eventcraft_module8_test"));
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

test("Module 8 Participant Registration, Email Dispatch, QR Pass & Overbooking Guard", async (t) => {
  let orgAToken = "";
  let techfestPublic = null;

  await t.test("Load published public TechFest event and authenticate Org A", async () => {
    const pubRes = await fetch(`${baseUrl}/api/public/events/techfest-2027`);
    const pubBody = await pubRes.json();
    assert.equal(pubRes.status, 200);
    techfestPublic = pubBody.event;
    assert.equal(techfestPublic.remainingSeats, 246);

    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "hello@northstarforum.in",
        password: "Northstar@2027",
      }),
    });
    assert.equal(loginRes.status, 200);
    orgAToken = (await loginRes.json()).token;
  });

  await t.test("Rejects draft event registration (400) and invalid dynamic form answers without consuming seats", async () => {
    const draftRes = await fetch(
      `${baseUrl}/api/public/events/web-accessibility-workshop-2027/register`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticketCategoryId: "000000000000000000000001",
          submittedData: { "Full Name": "Test", "Email Address": "a@b.com", "Phone Number": "+91 98111 22334" },
        }),
      }
    );
    assert.equal(draftRes.status, 400);

    const invalidFormRes = await fetch(`${baseUrl}/api/public/events/techfest-2027/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ticketCategoryId: techfestPublic.ticketCategories[0].id,
        submittedData: {
          "Full Name": "",
          "Email Address": "not-an-email",
          "Phone Number": "123",
          "College / Company": "IIT Delhi",
          "Current Track": "InvalidTrackOption",
        },
      }),
    });
    const invalidBody = await invalidFormRes.json();
    assert.equal(invalidFormRes.status, 400);
    assert.ok(invalidBody.fieldErrors["Full Name"]);
    assert.ok(invalidBody.fieldErrors["Email Address"]);
    assert.ok(invalidBody.fieldErrors["Phone Number"]);
    assert.ok(invalidBody.fieldErrors["Current Track"]);

    // Verify seats remained untouched at 246
    const afterInvalid = await fetch(`${baseUrl}/api/public/events/techfest-2027`);
    assert.equal((await afterInvalid.json()).event.remainingSeats, 246);
  });

  await t.test("Registers anonymous participant cleanly: saves sanitized DB record, generates PNG QR + ID, decrements seats, updates dashboard, and escapes HTML", async () => {
    assert.equal(escapeHtml(`<script>alert("x")</script>`), "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
    assert.equal(
      formatReadableSchedule("2027-02-18", "09:30", "17:30"),
      "Thu, Feb 18, 2027 • 9:30 AM – 5:30 PM"
    );
    assert.equal(normalizeSmtpPassword("smtp.gmail.com", "abcd efgh ijkl mnop"), "abcdefghijklmnop");
    assert.equal(sanitizeHttpHref("javascript:alert(1)"), "");
    assert.equal(sanitizeHttpHref("http://localhost:5173/ticket/EVT-2027-8F4A2C"), "http://localhost:5173/ticket/EVT-2027-8F4A2C");
    assert.equal(isPublicRoutableHttpUrl("http://localhost:5173/ticket/EVT-2027-8F4A2C"), false);
    assert.equal(isPublicRoutableHttpUrl("http://192.168.221.178:5173/ticket/EVT-2027-8F4A2C"), false);
    assert.equal(isPublicRoutableHttpUrl("https://eventcraft.app/ticket/EVT-2027-8F4A2C"), true);

    const prevFrom = process.env.EMAIL_FROM;
    const prevTransport = process.env.EMAIL_TRANSPORT;
    const prevOAuthKeys = {
      EMAIL_USER: process.env.EMAIL_USER,
      CLIENT_ID: process.env.CLIENT_ID,
      CLIENT_SECRET: process.env.CLIENT_SECRET,
      REFRESH_TOKEN: process.env.REFRESH_TOKEN,
      GOOGLE_USER: process.env.GOOGLE_USER,
      GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
      GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
      GOOGLE_REFRESH_TOKEN: process.env.GOOGLE_REFRESH_TOKEN,
    };

    try {
      process.env.EMAIL_FROM = '"EventCraft" <annamae58@ethereal.email>';
      assert.equal(
        resolveSenderAddress({ mode: "smtp", host: "smtp.gmail.com", user: "owner@gmail.com" }),
        '"EventCraft" <owner@gmail.com>'
      );
      assert.equal(
        resolveSenderAddress({ mode: "gmail-oauth2", host: "gmail", user: "oauth@gmail.com" }),
        '"EventCraft" <oauth@gmail.com>'
      );

      // Cloud env dashboards often store literal outer quotes pasted from .env files
      process.env.EMAIL_FROM = '"EventCraft <oauth@gmail.com>"';
      assert.equal(
        resolveSenderAddress({ mode: "gmail-oauth2", host: "gmail", user: "oauth@gmail.com" }),
        '"EventCraft" <oauth@gmail.com>'
      );

      delete process.env.EMAIL_TRANSPORT;
      process.env.EMAIL_USER = "sender@gmail.com";
      process.env.CLIENT_ID = "client-id-123";
      process.env.CLIENT_SECRET = "client-secret-456";
      process.env.REFRESH_TOKEN = "refresh-token-789";

      const oauthCreds = getOAuth2Credentials();
      assert.equal(oauthCreds.ready, true);
      assert.equal(oauthCreds.user, "sender@gmail.com");

      const selected = createEmailTransporter();
      assert.equal(selected.mode, "gmail-oauth2");
      assert.equal(selected.user, "sender@gmail.com");
      assert.equal(selected.transporter.options.service, "gmail");
      assert.equal(selected.transporter.options.auth.type, "OAuth2");

      delete process.env.EMAIL_USER;
      delete process.env.CLIENT_ID;
      delete process.env.CLIENT_SECRET;
      delete process.env.REFRESH_TOKEN;
      process.env.GOOGLE_USER = "authrepo@gmail.com";
      process.env.GOOGLE_CLIENT_ID = "google-client-id";
      process.env.GOOGLE_CLIENT_SECRET = "google-client-secret";
      process.env.GOOGLE_REFRESH_TOKEN = "google-refresh-token";

      const authRepoCreds = getOAuth2Credentials();
      assert.equal(authRepoCreds.ready, true);
      assert.equal(authRepoCreds.user, "authrepo@gmail.com");
      delete process.env.GOOGLE_USER;
      delete process.env.GOOGLE_CLIENT_ID;
      delete process.env.GOOGLE_CLIENT_SECRET;
      delete process.env.GOOGLE_REFRESH_TOKEN;
    } finally {
      if (prevFrom === undefined) delete process.env.EMAIL_FROM;
      else process.env.EMAIL_FROM = prevFrom;
      if (prevTransport === undefined) delete process.env.EMAIL_TRANSPORT;
      else process.env.EMAIL_TRANSPORT = prevTransport;
      for (const [k, v] of Object.entries(prevOAuthKeys)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }

    const emailContent = buildConfirmationEmailContent({
      participantName: "<b>Aarav</b>",
      event: {
        name: "TechFest <2027>",
        date: "2027-02-18",
        startTime: "09:30",
        endTime: "17:30",
        mode: "online",
        meetingLink: "javascript:alert(2)",
        organizerDetails: "Northstar Engineering Forum",
        contactEmail: "support@northstarforum.in",
      },
      registrationId: "EVT-2027-TEST01",
      ticketCategoryName: "General Admission",
      ticketUrl: "http://localhost:5173/ticket/EVT-2027-TEST01",
      eventUrl: "javascript:alert(1)",
      hasQrAttachment: true,
    });
    assert.ok(emailContent.html.includes("Thu, Feb 18, 2027 • 9:30 AM – 5:30 PM"));
    assert.ok(emailContent.html.includes("&lt;b&gt;Aarav&lt;/b&gt;"));
    assert.ok(emailContent.html.includes("&lt;2027&gt;"));
    assert.ok(emailContent.html.includes("Open Digital Ticket"));
    assert.ok(emailContent.html.includes("cid:eventcraft-ticket-qr"));
    assert.ok(emailContent.html.includes("TICKET PASS SUMMARY"));
    assert.ok(emailContent.html.includes("IMPORTANT NOTES"));
    assert.ok(!emailContent.html.includes("<script"));
    assert.ok(!emailContent.html.includes("javascript:alert"));
    const directHtml = getConfirmationEmailHtml({
      participantName: "Aarav",
      event: { name: "TechFest", date: "2027-02-18", mode: "offline", venue: "New Delhi" },
      registrationId: "EVT-2027-TEST02",
      ticketCategoryName: "Student Pass",
    });
    assert.ok(directHtml.includes("EVT-2027-TEST02"));

    const renderedEmail = await sendRegistrationConfirmationEmail({
      to: "attendee@example.com",
      participantName: "<b>Aarav</b>",
      event: {
        name: "TechFest <2027>",
        date: "2027-02-18",
        startTime: "09:30",
        endTime: "17:30",
        mode: "offline",
        venue: "India Habitat Centre, New Delhi",
      },
      registrationId: "EVT-2027-TEST01",
      ticketCategoryName: "General Admission",
      ticketUrl: "http://localhost:5173/ticket/EVT-2027-TEST01",
      eventUrl: "http://localhost:5173/event/techfest-2027",
      qrPngBuffer: Buffer.from("89504e470d0a1a0a", "hex"),
    });
    assert.equal(renderedEmail.sent, true);

    // Verify HTTPS Gmail REST transport (bypasses blocked cloud SMTP ports)
    const prevFetch = global.fetch;
    const prevEmailTransport = process.env.EMAIL_TRANSPORT;
    const prevGoogleKeys = {
      GOOGLE_USER: process.env.GOOGLE_USER,
      GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
      GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
      GOOGLE_REFRESH_TOKEN: process.env.GOOGLE_REFRESH_TOKEN,
    };
    try {
      delete process.env.EMAIL_TRANSPORT;
      process.env.GOOGLE_USER = "rest-sender@gmail.com";
      process.env.GOOGLE_CLIENT_ID = "rest-client-id";
      process.env.GOOGLE_CLIENT_SECRET = "rest-client-secret";
      process.env.GOOGLE_REFRESH_TOKEN = "rest-refresh-token";

      const seenRequests = [];
      global.fetch = async (url, init = {}) => {
        seenRequests.push({ url: String(url), method: init.method, body: init.body, headers: init.headers });
        if (String(url).includes("oauth2.googleapis.com/token")) {
          return new Response(JSON.stringify({ access_token: "ya29.mock-access", expires_in: 3600 }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        return new Response(JSON.stringify({ id: "gmail-msg-101" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      };

      const restRes = await sendEmail({
        to: "attendee@example.com",
        subject: "TechFest Confirmation",
        text: "Confirmed",
        html: "<p>Confirmed</p>",
        attachments: [
          {
            filename: "qr.png",
            content: Buffer.from("89504e470d0a1a0a", "hex"),
            contentType: "image/png",
            cid: "eventcraft-ticket-qr",
          },
        ],
      });
      assert.equal(restRes.sent, true);
      assert.equal(restRes.mode, "gmail-rest");
      assert.equal(restRes.messageId, "gmail-msg-101");
      assert.equal(seenRequests.length, 2);
      assert.ok(seenRequests[1].url.includes("gmail.googleapis.com/gmail/v1/users/me/messages/send"));
      const rawJson = JSON.parse(seenRequests[1].body);
      assert.ok(typeof rawJson.raw === "string" && rawJson.raw.length > 40);
      assert.ok(!rawJson.raw.includes("+") && !rawJson.raw.includes("/") && !rawJson.raw.includes("="));
      const decodedMime = Buffer.from(rawJson.raw, "base64url").toString("utf8");
      assert.ok(decodedMime.includes('From: "EventCraft" <rest-sender@gmail.com>'));
      assert.ok(decodedMime.includes("Content-Type: multipart/related;"));
      assert.ok(decodedMime.includes("Content-ID: <eventcraft-ticket-qr>"));
      assert.ok(decodedMime.includes("X-Attachment-Id: eventcraft-ticket-qr"));
      assert.ok(decodedMime.includes('Content-Disposition: inline; filename="qr.png"'));
    } finally {
      global.fetch = prevFetch;
      if (prevEmailTransport === undefined) delete process.env.EMAIL_TRANSPORT;
      else process.env.EMAIL_TRANSPORT = prevEmailTransport;
      for (const [k, v] of Object.entries(prevGoogleKeys)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }

    const regRes = await fetch(`${baseUrl}/api/public/events/techfest-2027/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ticketCategoryId: techfestPublic.ticketCategories[0].id,
        submittedData: {
          "Full Name": "<b>Kavya Menon</b>",
          "Email Address": "KAVYA.MENON@EXAMPLE.IN",
          "Phone Number": "+91 98765 12340",
          "College / Company": "IIIT Hyderabad",
          "Current Track": "Backend / Full-Stack",
          "Afternoon Session Preference": "Systems & Backend Track",
          "Topics or Questions for Speakers": "<script>alert(1)</script>How do you test concurrency?",
        },
      }),
    });

    const regBody = await regRes.json();
    assert.equal(regRes.status, 201);
    assert.match(regBody.confirmation.registrationId, /^EVT-\d{4}-[A-F0-9]{6}$/);
    assert.match(regBody.confirmation.qrDataUrl, /^data:image\/png;base64,/);
    assert.match(regBody.confirmation.eventQrDataUrl, /^data:image\/png;base64,/);
    assert.match(regBody.confirmation.notepadQrDataUrl, /^data:image\/png;base64,/);
    assert.ok(regBody.confirmation.ticketUrl.endsWith(`/ticket/${regBody.confirmation.registrationId}`));
    assert.ok(regBody.confirmation.eventUrl.endsWith("/event/techfest-2027"));
    assert.ok(regBody.confirmation.notepadSummary.includes(regBody.confirmation.registrationId));
    assert.equal(regBody.confirmation.emailSent, true);
    assert.equal(regBody.confirmation.participantName, "Kavya Menon");
    assert.equal(regBody.confirmation.participantEmail, "kavya.menon@example.in");
    assert.equal(regBody.confirmation.ticketCategoryName, "General Admission");

    // Verify public /api/public/tickets/:registrationId scan destination endpoint
    const ticketRes = await fetch(
      `${baseUrl}/api/public/tickets/${regBody.confirmation.registrationId}`
    );
    const ticketBody = await ticketRes.json();
    assert.equal(ticketRes.status, 200);
    assert.equal(ticketBody.ticket.registrationId, regBody.confirmation.registrationId);
    assert.equal(ticketBody.ticket.participantEmail, undefined);
    assert.equal(ticketBody.ticket.participantEmailHint, "k****@example.in");
    assert.equal(ticketBody.ticket.event.slug, "techfest-2027");

    const badTicket = await fetch(`${baseUrl}/api/public/tickets/INVALID_ID`);
    assert.equal(badTicket.status, 400);

    // Verify DB record sanitized XSS tags
    const savedDoc = await Registration.findOne({
      registrationId: regBody.confirmation.registrationId,
    }).lean();
    assert.ok(savedDoc);
    assert.equal(
      savedDoc.submittedData["Topics or Questions for Speakers"],
      "alert(1)How do you test concurrency?"
    );

    // Verify public page seat count decremented (246 -> 245)
    const afterPub = await fetch(`${baseUrl}/api/public/events/techfest-2027`);
    const afterPubBody = await afterPub.json();
    assert.equal(afterPubBody.event.remainingSeats, 245);
    assert.equal(afterPubBody.event.ticketCategories[0].registeredCount, 2);

    // Verify organizer dashboard updated live (84 -> 85 across TechFest 4 + Bootcamp 80 + new 1)
    const dashRes = await fetch(`${baseUrl}/api/dashboard/summary`, {
      headers: { Authorization: `Bearer ${orgAToken}` },
    });
    const dashBody = await dashRes.json();
    assert.equal(dashRes.status, 200);
    assert.equal(dashBody.stats.totalRegistrations, 85);
    assert.equal(dashBody.recentRegistrations[0].registrationId, regBody.confirmation.registrationId);
  });

  await t.test("Concurrent registrations on 1-seat limit allow strictly 1 and auto-close page as Sold Out", async () => {
    const createRes = await fetch(`${baseUrl}/api/events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({
        name: "Single Seat Express Demo",
        description: "One-seat public checkout race test validating automatic sold-out closure.",
        category: "Workshop",
        date: "2027-11-05",
        mode: "online",
        meetingLink: "https://meet.northstarforum.in/one-seat",
        contactEmail: "express@northstarforum.in",
        maxCapacity: 1,
        registrationStartDate: "2026-01-01T00:00",
        registrationEndDate: "2027-11-04T23:59",
        ticketCategories: [{ name: "Solo Pass", description: "1 seat total", quantity: 1 }],
      }),
    });
    assert.equal(createRes.status, 201);
    const soloEvent = (await createRes.json()).event;

    await fetch(`${baseUrl}/api/events/${soloEvent.id}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({ status: "published" }),
    });

    const tierId = soloEvent.ticketCategories[0].id;
    const [r1, r2] = await Promise.all([
      fetch(`${baseUrl}/api/public/events/${soloEvent.slug}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticketCategoryId: tierId,
          submittedData: {
            "Full Name": "Visitor One",
            "Email Address": "one@test.in",
            "Phone Number": "+91 98111 00001",
          },
        }),
      }),
      fetch(`${baseUrl}/api/public/events/${soloEvent.slug}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticketCategoryId: tierId,
          submittedData: {
            "Full Name": "Visitor Two",
            "Email Address": "two@test.in",
            "Phone Number": "+91 98111 00002",
          },
        }),
      }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [201, 409]);

    const checkSoldOut = await fetch(`${baseUrl}/api/public/events/${soloEvent.slug}`);
    const soldOutBody = await checkSoldOut.json();
    assert.equal(soldOutBody.event.remainingSeats, 0);
    assert.equal(soldOutBody.event.isRegistrationOpen, false);
    assert.equal(soldOutBody.event.closedReason, "sold_out");
    assert.equal(await Event.countDocuments({ _id: soloEvent.id, claimedCount: 1 }), 1);
  });

  await t.test("Blocks duplicate ticket generation on same email or normalized phone while allowing shared attendee names", async () => {
    const beforeCheck = await fetch(`${baseUrl}/api/public/events/techfest-2027`);
    const beforeSeats = (await beforeCheck.json()).event.remainingSeats;
    const tierId = techfestPublic.ticketCategories[1].id;

    // 1. Same email (different case, new name & phone) -> blocked
    const dupEmailRes = await fetch(`${baseUrl}/api/public/events/techfest-2027/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ticketCategoryId: tierId,
        submittedData: {
          "Full Name": "Nikhil Varma",
          "Email Address": "  KAVYA.MENON@example.in ",
          "Phone Number": "+91 98111 77701",
          "College / Company": "IIT Madras",
          "Current Track": "Backend / Full-Stack",
        },
      }),
    });
    assert.equal(dupEmailRes.status, 409);
    const dupEmailBody = await dupEmailRes.json();
    assert.equal(dupEmailBody.code, "DUPLICATE_REGISTRATION");
    assert.ok(dupEmailBody.duplicateFields.includes("email"));
    assert.ok(dupEmailBody.fieldErrors["Email Address"]);
    assert.match(dupEmailBody.message, /new details/i);

    // 2. Same phone in unformatted 10-digit form (new name & email) -> blocked
    const dupPhoneRes = await fetch(`${baseUrl}/api/public/events/techfest-2027/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ticketCategoryId: tierId,
        submittedData: {
          "Full Name": "Ananya Iyer",
          "Email Address": "ananya.iyer@example.in",
          "Phone Number": "9876512340",
          "College / Company": "NIT Surathkal",
          "Current Track": "Frontend Developer",
        },
      }),
    });
    assert.equal(dupPhoneRes.status, 409);
    const dupPhoneBody = await dupPhoneRes.json();
    assert.equal(dupPhoneBody.code, "DUPLICATE_REGISTRATION");
    assert.ok(dupPhoneBody.duplicateFields.includes("phone"));
    assert.ok(dupPhoneBody.fieldErrors["Phone Number"]);

    // 3. Legacy un-normalized "+91" phone record matched even when submitted without "+91"
    await Registration.collection.updateOne(
      { participantEmail: "sneha.nair@dtu.ac.in" },
      { $unset: { participantPhoneNormalized: "" } }
    );
    const dupLegacyPhoneRes = await fetch(`${baseUrl}/api/public/events/techfest-2027/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ticketCategoryId: tierId,
        submittedData: {
          "Full Name": "Legacy Phone Guard Check",
          "Email Address": "legacy.phone.guard@example.in",
          "Phone Number": "9910455321",
          "College / Company": "DTU Delhi",
          "Current Track": "Backend / Full-Stack",
        },
      }),
    });
    assert.equal(dupLegacyPhoneRes.status, 409);
    const dupLegacyPhoneBody = await dupLegacyPhoneRes.json();
    assert.equal(dupLegacyPhoneBody.code, "DUPLICATE_REGISTRATION");
    assert.ok(dupLegacyPhoneBody.duplicateFields.includes("phone"));
    assert.ok(dupLegacyPhoneBody.fieldErrors["Phone Number"]);

    // Verify zero seats were deducted across all blocked duplicate attempts
    const midCheck = await fetch(`${baseUrl}/api/public/events/techfest-2027`);
    assert.equal((await midCheck.json()).event.remainingSeats, beforeSeats);

    // 4. Same attendee name ("  kavya   MENON ") with new email & phone -> allowed
    const sameNameAllowedRes = await fetch(`${baseUrl}/api/public/events/techfest-2027/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ticketCategoryId: tierId,
        submittedData: {
          "Full Name": "  kavya   MENON ",
          "Email Address": "kavya.other@example.in",
          "Phone Number": "+91 98111 77702",
          "College / Company": "BITS Pilani",
          "Current Track": "Backend / Full-Stack",
        },
      }),
    });
    assert.equal(sameNameAllowedRes.status, 201);
    const sameNameBody = await sameNameAllowedRes.json();
    assert.match(sameNameBody.confirmation.registrationId, /^EVT-\d{4}-[A-F0-9]{6}$/);

    // Verify exactly 1 seat was consumed by the distinct person sharing the name
    const afterCheck = await fetch(`${baseUrl}/api/public/events/techfest-2027`);
    assert.equal((await afterCheck.json()).event.remainingSeats, beforeSeats - 1);
  });

  await t.test("Simultaneous duplicate requests issue strictly 1 pass and allow same person on a different event", async () => {
    const createRes = await fetch(`${baseUrl}/api/events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({
        name: "Multi Seat Identity Guard Demo",
        description: "Validates concurrent duplicate locking and per-event identity scoping cleanly.",
        category: "Summit",
        date: "2027-12-02",
        mode: "online",
        meetingLink: "https://meet.northstarforum.in/identity-guard",
        contactEmail: "guard@northstarforum.in",
        maxCapacity: 3,
        registrationStartDate: "2026-01-01T00:00",
        registrationEndDate: "2027-12-01T23:59",
        ticketCategories: [{ name: "General Pass", description: "3 seats", quantity: 3 }],
      }),
    });
    assert.equal(createRes.status, 201);
    const multiEvent = (await createRes.json()).event;

    await fetch(`${baseUrl}/api/events/${multiEvent.id}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({ status: "published" }),
    });

    const tierId = multiEvent.ticketCategories[0].id;
    const payload = {
      ticketCategoryId: tierId,
      submittedData: {
        "Full Name": "Kavya Menon",
        "Email Address": "kavya.menon@example.in",
        "Phone Number": "+91 98765 12340",
      },
    };

    const [a, b] = await Promise.all([
      fetch(`${baseUrl}/api/public/events/${multiEvent.slug}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }),
      fetch(`${baseUrl}/api/public/events/${multiEvent.slug}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }),
    ]);

    assert.deepEqual([a.status, b.status].sort(), [201, 409]);
    const checkAfter = await fetch(`${baseUrl}/api/public/events/${multiEvent.slug}`);
    assert.equal((await checkAfter.json()).event.remainingSeats, 2);
  });
});
