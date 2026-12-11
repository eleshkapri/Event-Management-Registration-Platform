const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const Organization = require("../models/organization.model");
const TokenBlacklist = require("../models/tokenBlacklist.model");
const { getJwtSecret, hashTokenDigest } = require("../utils/security");

function extractBearerToken(req) {
  const header = req.headers.authorization;
  if (header && typeof header === "string" && header.startsWith("Bearer ")) {
    const clean = header.slice(7).trim();
    if (clean) return clean;
  }
  return null;
}

function extractToken(req) {
  // Prefer explicit Authorization header over cookies when both are sent.
  const bearer = extractBearerToken(req);
  if (bearer) return bearer;
  if (req.cookies?.token && typeof req.cookies.token === "string") {
    return req.cookies.token;
  }
  return null;
}

function extractAllTokens(req) {
  const tokens = [];
  const bearer = extractBearerToken(req);
  if (bearer) tokens.push(bearer);
  if (req.cookies?.token && typeof req.cookies.token === "string" && req.cookies.token !== bearer) {
    tokens.push(req.cookies.token);
  }
  return tokens;
}

async function authOrganization(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      return res.status(401).json({ message: "Authentication required." });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, getJwtSecret(), { algorithms: ["HS256"] });
    } catch {
      return res.status(401).json({ message: "Invalid or expired session token." });
    }

    if (!decoded?.id || !mongoose.isValidObjectId(decoded.id)) {
      return res.status(401).json({ message: "Invalid session claims." });
    }

    const tokenDigest = hashTokenDigest(token);
    const blacklisted = await TokenBlacklist.exists({
      token: { $in: [tokenDigest, token] },
    });
    if (blacklisted) {
      return res.status(401).json({ message: "Session has been signed out. Please sign in again." });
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

module.exports = { extractToken, extractAllTokens, authOrganization };
