const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const Event = require("../models/event.model");
const Organization = require("../models/organization.model");
const Registration = require("../models/registration.model");
const TicketCategory = require("../models/ticketCategory.model");
const { issueToken, getCookieOptions } = require("./auth.controller");
const {
  adminEventModerationSchema,
  toggleOrgStatusSchema,
} = require("../validators/admin.validator");
const { loginSchema } = require("../validators/auth.validator");

const DUMMY_HASH = "$2b$10$CwTycUXWue0Thq9StjUM0uJ8uW7M0nH2R1K8yG2lM4f2qM7pG7l2W";

async function adminLoginController(req, res) {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.issues?.[0]?.message || "Please enter a valid admin email and password.",
      });
    }

    const { email, password } = parsed.data;
    const account = await Organization.findOne({ email }).select("+password");

    if (!account) {
      await bcrypt.compare(password, DUMMY_HASH);
      return res.status(401).json({ message: "Invalid administrator credentials." });
    }

    const validPassword = await bcrypt.compare(password, account.password);
    if (!validPassword) {
      return res.status(401).json({ message: "Invalid administrator credentials." });
    }

    if (account.role !== "admin") {
      return res.status(403).json({
        message: "This account does not have platform administrator permissions.",
      });
    }

    if (account.isActive === false) {
      return res.status(403).json({ message: "Administrator account is inactive." });
    }

    const token = issueToken(account);
    res.cookie("token", token, getCookieOptions());

    return res.status(200).json({
      message: "Signed in to Platform Admin Console.",
      token,
      organization: account.toJSON(),
    });
  } catch {
    return res.status(500).json({ message: "Could not complete administrator login." });
  }
}

async function getAdminOverviewController(_req, res) {
  try {
    const [orgDocs, eventDocs, totalRegistrations, regByOrgAgg, regByEventAgg, tierByEventAgg] =
      await Promise.all([
        Organization.find({ role: { $ne: "admin" } })
          .select("name email phone description logoUrl role isActive createdAt")
          .sort({ createdAt: -1 })
          .lean(),
        Event.find({})
          .select("slug name category date mode venue status maxCapacity claimedCount organizationId createdAt")
          .populate("organizationId", "name email isActive")
          .sort({ createdAt: -1 })
          .lean(),
        Registration.countDocuments({}),
        Registration.aggregate([
          { $group: { _id: "$organizationId", count: { $sum: 1 } } },
        ]),
        Registration.aggregate([
          { $group: { _id: "$eventId", count: { $sum: 1 } } },
        ]),
        TicketCategory.aggregate([
          { $group: { _id: "$eventId", claimed: { $sum: "$registeredCount" } } },
        ]),
      ]);

    const orgRegMap = new Map(regByOrgAgg.map((row) => [String(row._id), Number(row.count) || 0]));
    const eventRegMap = new Map(regByEventAgg.map((row) => [String(row._id), Number(row.count) || 0]));
    const eventTierMap = new Map(tierByEventAgg.map((row) => [String(row._id), Number(row.claimed) || 0]));

    const eventCountByOrg = new Map();
    const seededClaimedByOrg = new Map();

    const events = eventDocs.map((ev) => {
      const orgIdStr = ev.organizationId?._id
        ? String(ev.organizationId._id)
        : String(ev.organizationId || "");
      eventCountByOrg.set(orgIdStr, (eventCountByOrg.get(orgIdStr) || 0) + 1);

      const claimedCount = Math.max(
        eventTierMap.get(String(ev._id)) || 0,
        Number(ev.claimedCount) || 0
      );
      const regRecordsCount = eventRegMap.get(String(ev._id)) || 0;
      const effectiveRegs = Math.max(claimedCount, regRecordsCount);
      seededClaimedByOrg.set(orgIdStr, (seededClaimedByOrg.get(orgIdStr) || 0) + effectiveRegs);

      return {
        id: String(ev._id),
        slug: ev.slug,
        name: ev.name,
        category: ev.category,
        date: ev.date,
        mode: ev.mode,
        venue: ev.venue,
        status: ev.status,
        maxCapacity: Number(ev.maxCapacity) || 0,
        claimedSeats: effectiveRegs,
        organizationId: orgIdStr,
        organizationName: ev.organizationId?.name || "Organization",
        organizationEmail: ev.organizationId?.email || "",
        organizationActive: ev.organizationId?.isActive !== false,
        createdAt: ev.createdAt,
      };
    });

    const organizations = orgDocs.map((org) => {
      const idStr = String(org._id);
      const regCount = Math.max(orgRegMap.get(idStr) || 0, seededClaimedByOrg.get(idStr) || 0);
      return {
        id: idStr,
        name: org.name,
        email: org.email,
        phone: org.phone,
        description: org.description,
        logoUrl: org.logoUrl,
        role: org.role,
        isActive: org.isActive !== false,
        eventCount: eventCountByOrg.get(idStr) || 0,
        registrationCount: regCount,
        createdAt: org.createdAt,
      };
    });

    const totalClaimedAcrossEvents = events.reduce((sum, e) => sum + e.claimedSeats, 0);

    return res.status(200).json({
      stats: {
        totalOrganizations: organizations.length,
        activeOrganizations: organizations.filter((o) => o.isActive).length,
        inactiveOrganizations: organizations.filter((o) => !o.isActive).length,
        totalEvents: events.length,
        publishedEvents: events.filter((e) => e.status === "published").length,
        takenDownEvents: events.filter((e) => e.status === "takedown").length,
        totalRegistrations: Math.max(totalRegistrations, totalClaimedAcrossEvents),
        recordedRegistrations: totalRegistrations,
      },
      organizations,
      events,
    });
  } catch {
    return res.status(500).json({ message: "Could not load platform administration overview." });
  }
}

async function toggleOrganizationStatusController(req, res) {
  try {
    const targetId = req.params.id;
    if (!targetId || !mongoose.isValidObjectId(targetId)) {
      return res.status(400).json({ message: "Invalid organization identifier." });
    }

    const parsed = toggleOrgStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.issues?.[0]?.message || "Invalid organization activation payload.",
      });
    }

    if (String(targetId) === String(req.organization._id)) {
      return res.status(400).json({
        message: "Administrators cannot deactivate their own active account.",
      });
    }

    const org = await Organization.findById(targetId);
    if (!org) {
      return res.status(404).json({ message: "Organization account not found." });
    }

    if (org.role === "admin") {
      return res.status(403).json({
        message: "Platform administrator accounts cannot be toggled here.",
      });
    }

    org.isActive = parsed.data.isActive;
    await org.save();

    return res.status(200).json({
      message: org.isActive
        ? `Activated organization "${org.name}".`
        : `Deactivated organization "${org.name}". Access and public pages suspended.`,
      organization: org.toJSON(),
    });
  } catch {
    return res.status(500).json({ message: "Could not update organization status." });
  }
}

async function moderateEventStatusController(req, res) {
  try {
    const targetId = req.params.id;
    if (!targetId || !mongoose.isValidObjectId(targetId)) {
      return res.status(400).json({ message: "Invalid event identifier." });
    }

    const parsed = adminEventModerationSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.issues?.[0]?.message || "Invalid moderation status.",
      });
    }

    const event = await Event.findById(targetId).populate("organizationId", "name email isActive");
    if (!event) {
      return res.status(404).json({ message: "Event not found." });
    }

    event.status = parsed.data.status;
    await event.save();

    return res.status(200).json({
      message:
        event.status === "takedown"
          ? `Event "${event.name}" was taken down from public view.`
          : `Event "${event.name}" status updated to ${event.status}.`,
      event: {
        id: String(event._id),
        slug: event.slug,
        name: event.name,
        status: event.status,
      },
    });
  } catch {
    return res.status(500).json({ message: "Could not update event moderation status." });
  }
}

module.exports = {
  adminLoginController,
  getAdminOverviewController,
  toggleOrganizationStatusController,
  moderateEventStatusController,
};
