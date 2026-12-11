/**
 * Enforces strict platform administrator role verification after authOrganization.
 */
function requireAdmin(req, res, next) {
  if (!req.organization || req.organization.role !== "admin") {
    return res.status(403).json({
      message: "Administrator privileges are required for this action.",
    });
  }
  return next();
}

module.exports = { requireAdmin };
