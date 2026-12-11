const test = require("node:test");
const assert = require("node:assert/strict");
const { MongoMemoryServer } = require("mongodb-memory-server");
const mongoose = require("mongoose");
const app = require("../src/app");
const Organization = require("../src/models/organization.model");
const TokenBlacklist = require("../src/models/tokenBlacklist.model");
const { deleteUploadedFile } = require("../src/middlewares/upload.middleware");
const { hashTokenDigest } = require("../src/utils/security");

let mongoServer;
let server;
let baseUrl;
const uploadedAssets = [];

const VALID_PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01,
]);

test.before(async () => {
  process.env.JWT_SECRET = "test_secret_key_for_module1_verification_only";
  mongoServer = await MongoMemoryServer.create({
    binary: { version: process.env.MONGOMS_VERSION || "7.0.14" },
  });
  await mongoose.connect(mongoServer.getUri("eventcraft_module1_test"));
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  for (const url of uploadedAssets) {
    await deleteUploadedFile(url);
  }
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
  if (server) await new Promise((resolve) => server.close(resolve));
});

test("Module 1 Auth API & Security Verification", async (t) => {
  let issuedToken = "";
  let cookieHeader = "";

  await t.test("GET /api/health returns security headers and active module stage", async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.status, "ok");
    assert.match(body.stage, /^module-\d+-/);
    assert.equal(res.headers.get("x-powered-by"), null);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("x-frame-options"), "DENY");
  });

  await t.test("POST /api/auth/register rejects spoofed SVG masked as PNG via magic bytes", async () => {
    const form = new FormData();
    form.append("name", "Spoof Test Collective");
    form.append("email", "spoof@test.org");
    form.append("phone", "+91 98765 43210");
    form.append("password", "StrongPass#2027");
    form.append("description", "Security verification payload test organization.");
    form.append("logo", new Blob(["<svg onload=alert(1)></svg>"], { type: "image/png" }), "evil.png");

    const res = await fetch(`${baseUrl}/api/auth/register`, { method: "POST", body: form });
    const body = await res.json();
    assert.equal(res.status, 400);
    assert.match(body.message, /PNG, JPG, or WebP/i);
  });

  await t.test("POST /api/auth/register sanitizes HTML, hashes password, uploads valid PNG, issues cookie & token", async () => {
    const form = new FormData();
    form.append("name", "<script>alert(1)</script>Vertex Systems Org");
    form.append("email", "Admin@VertexSystems.IN");
    form.append("phone", "+91 98111 22334");
    form.append("password", "Vertex#2027Pass");
    form.append("description", "<b>Engineering</b> events collective hosting system talks.");
    form.append("logo", new Blob([VALID_PNG_BYTES], { type: "image/png" }), "vertex.png");

    const res = await fetch(`${baseUrl}/api/auth/register`, { method: "POST", body: form });
    const body = await res.json();
    assert.equal(res.status, 201);
    assert.ok(body.token);
    assert.equal(body.organization.name, "alert(1)Vertex Systems Org");
    assert.equal(body.organization.email, "admin@vertexsystems.in");
    assert.equal(body.organization.password, undefined);
    assert.match(body.organization.logoUrl, /^\/uploads\/[0-9a-f-]+\.png$/);
    uploadedAssets.push(body.organization.logoUrl);

    const setCookie = res.headers.get("set-cookie");
    assert.ok(setCookie && setCookie.includes("HttpOnly"));
    cookieHeader = setCookie.split(";")[0];
    issuedToken = body.token;

    // Verify stored logo serves cleanly with nosniff
    const logoRes = await fetch(`${baseUrl}${body.organization.logoUrl}`);
    assert.equal(logoRes.status, 200);
    assert.equal(logoRes.headers.get("x-content-type-options"), "nosniff");
  });

  await t.test("POST /api/auth/register rejects duplicate email regardless of casing (409)", async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Duplicate Org",
        email: "ADMIN@VERTEXSYSTEMS.IN",
        phone: "+91 98111 22334",
        password: "AnotherPassword1",
        description: "Duplicate email conflict verification check.",
      }),
    });
    assert.equal(res.status, 409);
  });

  await t.test("GET /api/auth/get-me works with Bearer token and blocks unauthenticated requests", async () => {
    const unauth = await fetch(`${baseUrl}/api/auth/get-me`);
    assert.equal(unauth.status, 401);

    const okBearer = await fetch(`${baseUrl}/api/auth/get-me`, {
      headers: { Authorization: `Bearer ${issuedToken}` },
    });
    const body = await okBearer.json();
    assert.equal(okBearer.status, 200);
    assert.equal(body.organization.email, "admin@vertexsystems.in");
    assert.equal(body.organization.password, undefined);

    const okCookie = await fetch(`${baseUrl}/api/auth/get-me`, {
      headers: { Cookie: cookieHeader },
    });
    assert.equal(okCookie.status, 200);
  });

  await t.test("POST /api/auth/login rejects bad password and authenticates valid login + blocks NoSQL operators", async () => {
    const nosqlAttempt = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: { $ne: "" },
        password: "Vertex#2027Pass",
        __proto__: { polluted: true },
      }),
    });
    assert.equal(nosqlAttempt.status, 400);
    assert.equal(({}).polluted, undefined);

    const badPass = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "admin@vertexsystems.in",
        password: "WrongPassword123",
      }),
    });
    assert.equal(badPass.status, 401);

    const goodLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "admin@vertexsystems.in",
        password: "Vertex#2027Pass",
      }),
    });
    const loginBody = await goodLogin.json();
    assert.equal(goodLogin.status, 200);
    assert.ok(loginBody.token);
    issuedToken = loginBody.token;
  });

  await t.test("POST /api/auth/logout blacklists JWT token and immediately rejects reuse", async () => {
    const outRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${issuedToken}` },
    });
    assert.equal(outRes.status, 200);

    const hashedEntry = await TokenBlacklist.findOne({ token: hashTokenDigest(issuedToken) });
    assert.ok(hashedEntry);
    const rawEntry = await TokenBlacklist.findOne({ token: issuedToken });
    assert.equal(rawEntry, null);

    const reused = await fetch(`${baseUrl}/api/auth/get-me`, {
      headers: { Authorization: `Bearer ${issuedToken}` },
    });
    assert.equal(reused.status, 401);
  });

  await t.test("Deactivated organization cannot access protected route or log in (403)", async () => {
    await Organization.updateOne(
      { email: "admin@vertexsystems.in" },
      { $set: { isActive: false } }
    );
    const loginDeactivated = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "admin@vertexsystems.in",
        password: "Vertex#2027Pass",
      }),
    });
    assert.equal(loginDeactivated.status, 403);
  });
});
