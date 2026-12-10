const test = require("node:test");
const assert = require("node:assert/strict");
const { MongoMemoryServer } = require("mongodb-memory-server");
const mongoose = require("mongoose");
const app = require("../src/app");
const { seedDemoOrganization } = require("../src/services/seed.service");
const { validateDynamicSubmission } = require("../src/validators/form.validator");

let mongoServer;
let server;
let baseUrl;

test.before(async () => {
  process.env.JWT_SECRET = "test_secret_key_for_module5_form_builder_verification";
  mongoServer = await MongoMemoryServer.create({
    binary: { version: process.env.MONGOMS_VERSION || "7.0.14" },
  });
  await mongoose.connect(mongoServer.getUri("eventcraft_module5_test"));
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

test("Module 5 Dynamic Registration Form Builder & Server Validation Engine", async (t) => {
  let orgAToken = "";
  let orgBToken = "";
  let targetEventId = "";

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
    const techfest = listBody.events.find((e) => e.slug === "techfest-2027");
    assert.ok(techfest);
    assert.equal(techfest.formFields.length, 7);
    targetEventId = techfest.id;

    const formB = new FormData();
    formB.append("name", "Form Security Testers");
    formB.append("email", "ops@formsec.in");
    formB.append("phone", "+91 98444 55667");
    formB.append("password", "FormSec#2027");
    formB.append("description", "Independent org validating Module 5 cross-org access rejection.");
    const regB = await fetch(`${baseUrl}/api/auth/register`, { method: "POST", body: formB });
    assert.equal(regB.status, 201);
    orgBToken = (await regB.json()).token;
  });

  await t.test("PUT /api/events/:id/form blocks unauthenticated (401) and cross-org (403)", async () => {
    const sample = {
      formFields: [{ id: "fld_1", label: "Full Name", type: "short_text", required: true }],
    };

    const unauth = await fetch(`${baseUrl}/api/events/${targetEventId}/form`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sample),
    });
    assert.equal(unauth.status, 401);

    const crossOrg = await fetch(`${baseUrl}/api/events/${targetEventId}/form`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgBToken}`,
      },
      body: JSON.stringify(sample),
    });
    assert.equal(crossOrg.status, 403);
  });

  await t.test("PUT /api/events/:id/form rejects bad schemas (empty options, duplicate labels, inverted ranges)", async () => {
    const emptyOpts = await fetch(`${baseUrl}/api/events/${targetEventId}/form`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({
        formFields: [
          { id: "fld_1", label: "Track", type: "dropdown", required: true, options: ["   ", ""] },
        ],
      }),
    });
    assert.equal(emptyOpts.status, 400);

    const dupLabel = await fetch(`${baseUrl}/api/events/${targetEventId}/form`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({
        formFields: [
          { id: "fld_1", label: "Full Name", type: "short_text", required: true },
          { id: "fld_2", label: "full name", type: "short_text", required: false },
        ],
      }),
    });
    assert.equal(dupLabel.status, 400);

    const badNumberBounds = await fetch(`${baseUrl}/api/events/${targetEventId}/form`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({
        formFields: [
          { id: "fld_1", label: "Age", type: "number", required: true, min: 50, max: 18 },
        ],
      }),
    });
    assert.equal(badNumberBounds.status, 400);
  });

  await t.test("Owner saves all field types + custom validation rules, persists on GET, and shared validator enforces rules", async () => {
    const richFields = [
      { id: "fld_name", label: "<b>Full Name</b>", type: "short_text", required: true, minLength: 3, maxLength: 60 },
      { id: "fld_email", label: "Email Address", type: "email", required: true },
      { id: "fld_phone", label: "Phone Number", type: "phone", required: true },
      { id: "fld_age", label: "Age", type: "number", required: true, min: 16, max: 99 },
      { id: "fld_dob", label: "Date of Birth", type: "date", required: false },
      { id: "fld_track", label: "Primary Track", type: "dropdown", required: true, options: ["Backend", "Frontend"] },
      { id: "fld_tshirt", label: "Pass Format", type: "radio", required: true, options: ["Digital", "Badge"] },
      { id: "fld_topics", label: "Workshops", type: "checkbox", required: true, options: ["API Security", "CSS Motion"] },
      { id: "fld_bio", label: "Address / Notes", type: "long_text", required: false, minLength: 10 },
      { id: "fld_cv", label: "Portfolio Attachment", type: "file", required: false },
    ];

    const saveRes = await fetch(`${baseUrl}/api/events/${targetEventId}/form`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgAToken}`,
      },
      body: JSON.stringify({ formFields: richFields }),
    });
    const saveBody = await saveRes.json();
    assert.equal(saveRes.status, 200);
    assert.equal(saveBody.event.formFields.length, 10);
    assert.equal(saveBody.event.formFields[0].label, "Full Name");
    assert.equal(saveBody.event.formFields[0].minLength, 3);
    assert.equal(saveBody.event.formFields[3].min, 16);

    const getRes = await fetch(`${baseUrl}/api/events/${targetEventId}`, {
      headers: { Authorization: `Bearer ${orgAToken}` },
    });
    const getBody = await getRes.json();
    assert.equal(getRes.status, 200);
    assert.equal(getBody.event.formFields.length, 10);

    // Dynamic submission validator rejects invalid answers
    const badSubmission = validateDynamicSubmission(getBody.event.formFields, {
      "Full Name": "Al", // < minLength 3
      "Email Address": "not-an-email",
      "Phone Number": "123",
      "Age": "12", // < min 16
      "Primary Track": "HackedTrack", // not in options
      "Pass Format": "Digital",
      "Workshops": [], // required checkbox empty
    });
    assert.equal(badSubmission.valid, false);
    assert.ok(badSubmission.fieldErrors["Full Name"]);
    assert.ok(badSubmission.fieldErrors["Email Address"]);
    assert.ok(badSubmission.fieldErrors["Phone Number"]);
    assert.ok(badSubmission.fieldErrors["Age"]);
    assert.ok(badSubmission.fieldErrors["Primary Track"]);
    assert.ok(badSubmission.fieldErrors["Workshops"]);

    // Valid answers pass and strip HTML
    const goodSubmission = validateDynamicSubmission(getBody.event.formFields, {
      "Full Name": "<b>Rohan Deshpande</b>",
      "Email Address": "ROHAN@EXAMPLE.COM",
      "Phone Number": "+91 98114 52980",
      "Age": 22,
      "Date of Birth": "2004-05-12",
      "Primary Track": "Backend",
      "Pass Format": "Digital",
      "Workshops": ["API Security"],
      "Address / Notes": "<script>alert(1)</script>Sector 15, Noida, Uttar Pradesh",
    });
    assert.equal(goodSubmission.valid, true);
    assert.equal(goodSubmission.participantName, "Rohan Deshpande");
    assert.equal(goodSubmission.participantEmail, "rohan@example.com");
    assert.equal(
      goodSubmission.submittedData["Address / Notes"],
      "alert(1)Sector 15, Noida, Uttar Pradesh"
    );
  });
});
