const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const Organization = require("../models/organization.model");
const TokenBlacklist = require("../models/tokenBlacklist.model");
const { getJwtSecret } = require("../utils/security");

function extractToken(req) {
  if (req.cookies?.token && typeof req.cookies.token === "string") {
    return req.cookies.token;
  }
  const header = req.headers.authorization;
  if (header && typeof header === "string" && header.startsWith("Bearer ")) {
    return header.slice(7).trim();
  }
  return null;
}

async function authOrganization(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      return res.status(401).json({ message: "Authentication required." });
    }

    const blacklisted = await TokenBlacklist.exists({ token });
    if (blacklisted) {
      return res.status(401).json({ message: "Session has been signed out. Please sign in again." });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, getJwtSecret());
    } catch {
      return res.status(401).json({ message: "Invalid or expired session token." });
    }

    if (!decoded?.id || !mongoose.isValidObjectId(decoded.id)) {
      return res.status(401).json({ message: "Invalid session claims." });
    }

    const org = await Organization.findById(decoded.id).select("-password");
    if (!org) {
      return res.status(401).json({ message: "Organization account no longer exists." });
    }
    if (org.isActive === false) {
      return res.status(403).json({ message: "Organization account has been deactivated." });
    }

    req.organization = org;
    req.token = token;
    req.tokenDecoded = decoded;
    return next();
  } catch {
    return res.status(500).json({ message: "Unable to verify session." });
  }
}

module.exports = { extractToken, authOrganization };
