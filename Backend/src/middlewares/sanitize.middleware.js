const { sanitizeMongoObject } = require("../utils/security");

function sanitizeRequestPayload(req, _res, next) {
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
    req.body = sanitizeMongoObject(req.body);
  }
  if (req.params && typeof req.params === "object") {
    for (const [k, v] of Object.entries(req.params)) {
      if (typeof v === "string") {
        req.params[k] = v.replace(/[$\0]/g, "");
      }
    }
  }
  next();
}

module.exports = { sanitizeRequestPayload };
