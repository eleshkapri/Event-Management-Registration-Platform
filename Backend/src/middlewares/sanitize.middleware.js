const { sanitizeMongoObject } = require("../utils/security");

function sanitizeRequestPayload(req, _res, next) {
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
    const rawSubmitted = req.body.submittedData;
    const cleanedBody = sanitizeMongoObject(req.body);
    // Preserve dot-containing form labels (e.g. "B.Tech Year") inside submittedData while blocking $ keys and nested dots.
    if (rawSubmitted && typeof rawSubmitted === "object" && !Array.isArray(rawSubmitted)) {
      cleanedBody.submittedData = sanitizeMongoObject(rawSubmitted, { allowTopLevelDots: true });
    }
    req.body = cleanedBody;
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
