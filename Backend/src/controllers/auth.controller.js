const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const Organization = require("../models/organization.model");
const TokenBlacklist = require("../models/tokenBlacklist.model");
const UploadAsset = require("../models/uploadAsset.model");
const { extractAllTokens } = require("../middlewares/auth.middleware");
const { deleteUploadedFile, saveValidatedImage } = require("../middlewares/upload.middleware");
const { getJwtSecret, hashTokenDigest } = require("../utils/security");
const { loginSchema, registerSchema } = require("../validators/auth.validator");

const DUMMY_HASH = "$2b$12$4TmrvAeZ6MhL0cu/rz8hQ.zR0bifL0luX7DBw6HYJt.uAQ6Htp5SC";

function getCookieOptions() {
  const isProd = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? "none" : "lax",
    path: "/",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
}

function issueToken(org) {
  return jwt.sign(
    {
      id: String(org._id),
      role: org.role || "org",
      jti: crypto.randomUUID(),
    },
    getJwtSecret(),
    { expiresIn: "7d" }
  );
}

async function registerOrganizationController(req, res) {
  let savedLogo = null;
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstErr = parsed.error.issues?.[0]?.message || "Invalid registration details.";
      return res.status(400).json({ message: firstErr, issues: parsed.error.issues });
    }

    const { name, email, phone, password, description } = parsed.data;
    const existing = await Organization.findOne({ email }).select("_id").lean();
    if (existing) {
      return res.status(409).json({ message: "An organization with this email already exists." });
    }

    if (req.file) {
      savedLogo = await saveValidatedImage(req.file);
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const org = await Organization.create({
      name,
      email,
      phone,
      password: passwordHash,
      description,
      logoUrl: savedLogo?.publicUrl || "",
    });

    if (savedLogo?.filename) {
      await UploadAsset.create({ filename: savedLogo.filename, organizationId: org._id }).catch(() => {});
    }

    const token = issueToken(org);
    res.cookie("token", token, getCookieOptions());

    return res.status(201).json({
      message: "Organization registered successfully.",
      token,
      organization: org.toJSON(),
    });
  } catch (err) {
    if (savedLogo?.publicUrl) {
      await deleteUploadedFile(savedLogo.publicUrl);
    }
    if (err?.code === 11000) {
      return res.status(409).json({ message: "An organization with this email already exists." });
    }
    if (err?.statusCode === 400) {
      return res.status(400).json({ message: err.message });
    }
    return res.status(500).json({ message: "Registration failed due to a server error." });
  }
}

async function loginOrganizationController(req, res) {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstErr = parsed.error.issues?.[0]?.message || "Please provide valid email and password.";
      return res.status(400).json({ message: firstErr });
    }

    const { email, password } = parsed.data;
    const org = await Organization.findOne({ email }).select("+password");

    if (!org) {
      await bcrypt.compare(password, DUMMY_HASH);
      return res.status(401).json({ message: "Invalid email or password." });
    }

    const validPassword = await bcrypt.compare(password, org.password);
    if (!validPassword) {
      return res.status(401).json({ message: "Invalid email or password." });
    }

    if (org.isActive === false) {
      return res.status(403).json({ message: "This organization account has been deactivated." });
    }

    const token = issueToken(org);
    res.cookie("token", token, getCookieOptions());

    return res.status(200).json({
      message: "Signed in successfully.",
      token,
      organization: org.toJSON(),
    });
  } catch {
    return res.status(500).json({ message: "Sign in failed due to a server error." });
  }
}

async function logoutOrganizationController(req, res) {
  try {
    const tokens = extractAllTokens(req);
    const secret = getJwtSecret();

    for (const token of tokens) {
      let decoded = null;
      try {
        decoded = jwt.verify(token, secret, { algorithms: ["HS256"] });
      } catch {
        decoded = null;
      }
      if (decoded) {
        const expiresAt =
          typeof decoded.exp === "number"
            ? new Date(decoded.exp * 1000)
            : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
        const digest = hashTokenDigest(token);

        await TokenBlacklist.updateOne(
          { token: digest },
          { $setOnInsert: { token: digest, expiresAt } },
          { upsert: true }
        );
      }
    }

    const cookieOpts = getCookieOptions();
    res.clearCookie("token", {
      httpOnly: cookieOpts.httpOnly,
      secure: cookieOpts.secure,
      sameSite: cookieOpts.sameSite,
      path: cookieOpts.path,
    });

    return res.status(200).json({ message: "Signed out successfully." });
  } catch {
    return res.status(500).json({ message: "Sign out failed." });
  }
}

async function getMeController(req, res) {
  return res.status(200).json({ organization: req.organization.toJSON() });
}

module.exports = {
  getCookieOptions,
  issueToken,
  registerOrganizationController,
  loginOrganizationController,
  logoutOrganizationController,
  getMeController,
};
