const mongoose = require("mongoose");
const Registration = require("../models/registration.model");
const TicketCategory = require("../models/ticketCategory.model");

function escapeRegexLiteral(text) {
  return String(text || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function escapeCsvCell(value) {
  const normalized = Array.isArray(value) ? value.join(", ") : String(value ?? "");
  const formulaSafe = /^[\s\uFEFF\xA0]*[=+\-@\t\r]/.test(normalized) ? `'${normalized}` : normalized;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
}

function formatTrendLabel(isoDay) {
  const parts = String(isoDay || "").split("-");
  if (parts.length !== 3) return isoDay;
  const dt = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
  if (Number.isNaN(dt.getTime())) return isoDay;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(dt);
}

function buildRegistrationsTrend(dayAggRows = []) {
  const byDay = new Map();
  for (const row of dayAggRows) {
    if (row?._id) {
      byDay.set(String(row._id), Number(row.count) || 0);
    }
  }

  const dayKeys = [];
  const today = new Date();
  for (let offset = 6; offset >= 0; offset -= 1) {
    const dt = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - offset));
    dayKeys.push(dt.toISOString().slice(0, 10));
  }

  const recentTotal = dayKeys.reduce((sum, key) => sum + (byDay.get(key) || 0), 0);
  if (recentTotal > 0 || byDay.size === 0) {
    return dayKeys.map((day) => ({
      date: day,
      day: formatTrendLabel(day),
      count: byDay.get(day) || 0,
    }));
  }

  const sortedActive = Array.from(byDay.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-7);

  return sortedActive.map(([day, count]) => ({
    date: day,
    day: formatTrendLabel(day),
    count,
  }));
}

function buildParticipantQuery(eventId, query = {}) {
  const filter = { eventId };

  const searchRaw = String(query.search || "").trim().slice(0, 120);
  if (searchRaw) {
    const rx = new RegExp(escapeRegexLiteral(searchRaw), "i");
    filter.$or = [
      { participantName: rx },
      { participantEmail: rx },
      { participantPhone: rx },
      { registrationId: rx },
    ];
  }

  const categoryId = String(query.categoryId || "").trim();
  if (categoryId && categoryId !== "all") {
    if (!mongoose.isValidObjectId(categoryId)) {
      return { error: "Invalid ticket category filter." };
    }
    filter.ticketCategoryId = new mongoose.Types.ObjectId(categoryId);
  }

  const dateStr = String(query.date || "").trim();
  if (dateStr) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return { error: "Invalid date filter format. Expected YYYY-MM-DD." };
    }
    const start = new Date(`${dateStr}T00:00:00.000Z`);
    const end = new Date(`${dateStr}T23:59:59.999Z`);
    if (Number.isNaN(start.getTime())) {
      return { error: "Invalid calendar date filter." };
    }
    filter.createdAt = { $gte: start, $lte: end };
  }

  return { filter };
}

function serializeParticipant(doc) {
  return {
    id: String(doc._id),
    registrationId: doc.registrationId,
    eventId: String(doc.eventId),
    ticketCategoryId: String(doc.ticketCategoryId),
    ticketCategoryName: doc.ticketCategoryName,
    participantName: doc.participantName,
    participantEmail: doc.participantEmail,
    participantPhone: doc.participantPhone,
    answers: doc.submittedData || {},
    status: doc.status || "confirmed",
    createdAt: doc.createdAt,
  };
}

async function getEventAnalyticsController(req, res) {
  try {
    const event = req.event;

    const [categories, regAggRows] = await Promise.all([
      TicketCategory.find({ eventId: event._id })
        .select("name description quantity registeredCount order")
        .sort({ order: 1 })
        .lean(),
      Registration.aggregate([
        { $match: { eventId: event._id, status: "confirmed" } },
        {
          $facet: {
            total: [{ $count: "count" }],
            byTier: [{ $group: { _id: "$ticketCategoryId", count: { $sum: 1 } } }],
            byDay: [
              { $match: { createdAt: { $ne: null } } },
              {
                $group: {
                  _id: {
                    $dateToString: {
                      format: "%Y-%m-%d",
                      date: "$createdAt",
                      timezone: "UTC",
                    },
                  },
                  count: { $sum: 1 },
                },
              },
              { $sort: { _id: 1 } },
            ],
          },
        },
      ]),
    ]);

    const facet = regAggRows[0] || {};
    const recordedTotal = Number(facet.total?.[0]?.count) || 0;
    const regCountsByTier = new Map(
      (facet.byTier || []).map((row) => [String(row._id), Number(row.count) || 0])
    );

    const totalCategoryClaimed = categories.reduce(
      (sum, t) => sum + (Number(t.registeredCount) || 0),
      0
    );
    const totalRegistrations = Math.max(recordedTotal, totalCategoryClaimed);
    const maxCapacity = Number(event.maxCapacity) || 0;
    const seatsRemaining = Math.max(0, maxCapacity - totalCategoryClaimed);
    const fillPercentage = maxCapacity > 0 ? Math.min(100, Math.round((totalCategoryClaimed / maxCapacity) * 100)) : 0;

    const categoryBreakdown = categories.map((cat) => {
      const claimed = Number(cat.registeredCount) || 0;
      const recordedCount = regCountsByTier.get(String(cat._id)) || 0;
      const qty = Number(cat.quantity) || 0;
      const remaining = Math.max(0, qty - claimed);
      return {
        id: String(cat._id),
        name: cat.name,
        description: cat.description,
        quantity: qty,
        registeredCount: claimed,
        recordedCount,
        remaining,
        fillPct: qty > 0 ? Math.min(100, Math.round((claimed / qty) * 100)) : 0,
      };
    });

    return res.status(200).json({
      analytics: {
        eventId: String(event._id),
        eventName: event.name,
        totalRegistrations,
        totalCategoryClaimed,
        maxCapacity,
        seatsRemaining,
        fillPercentage,
        categoryBreakdown,
        registrationsOverTime: buildRegistrationsTrend(facet.byDay || []),
      },
    });
  } catch {
    return res.status(500).json({ message: "Could not load event analytics." });
  }
}

async function listEventParticipantsController(req, res) {
  try {
    const event = req.event;
    const { error, filter } = buildParticipantQuery(event._id, req.query);
    if (error) {
      return res.status(400).json({ message: error });
    }

    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(2000, Math.max(1, Number.parseInt(req.query.limit, 10) || 500));
    const skip = (page - 1) * limit;

    const [docs, totalMatches, totalEventParticipants] = await Promise.all([
      Registration.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Registration.countDocuments(filter),
      Registration.countDocuments({ eventId: event._id }),
    ]);

    return res.status(200).json({
      participants: docs.map(serializeParticipant),
      totalMatches,
      totalEventParticipants,
      page,
      limit,
    });
  } catch {
    return res.status(500).json({ message: "Could not load registered participants." });
  }
}

async function exportEventParticipantsCsvController(req, res) {
  try {
    const event = req.event;
    const { error, filter } = buildParticipantQuery(event._id, req.query);
    if (error) {
      return res.status(400).json({ message: error });
    }

    const docs = await Registration.find(filter).sort({ createdAt: -1 }).limit(5000).lean();

    const dynamicLabels = Array.isArray(event.formFields)
      ? event.formFields.map((f) => f.label).filter(Boolean)
      : [];

    const extraAnswerKeys = [];
    const seenKeys = new Set(dynamicLabels);
    for (const doc of docs) {
      const dataObj = doc.submittedData || {};
      for (const k of Object.keys(dataObj)) {
        if (!seenKeys.has(k)) {
          seenKeys.add(k);
          extraAnswerKeys.push(k);
        }
      }
    }

    const allAnswerCols = [...dynamicLabels, ...extraAnswerKeys];
    const headers = [
      "Registration ID",
      "Participant Name",
      "Email Address",
      "Phone Number",
      "Ticket Category",
      "Status",
      "Registered At",
      ...allAnswerCols,
    ];

    const rows = docs.map((doc) => {
      const answers = doc.submittedData || {};
      return [
        escapeCsvCell(doc.registrationId),
        escapeCsvCell(doc.participantName),
        escapeCsvCell(doc.participantEmail),
        escapeCsvCell(doc.participantPhone),
        escapeCsvCell(doc.ticketCategoryName),
        escapeCsvCell(doc.status || "confirmed"),
        escapeCsvCell(doc.createdAt ? new Date(doc.createdAt).toISOString() : ""),
        ...allAnswerCols.map((col) => escapeCsvCell(answers[col] ?? "")),
      ].join(",");
    });

    const csvBody = `\uFEFF${[headers.map(escapeCsvCell).join(","), ...rows].join("\r\n")}`;
    const safeFileBase = String(event.slug || "event")
      .replace(/[^a-z0-9-_]/gi, "-")
      .replace(/-+/g, "-")
      .slice(0, 60);

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${safeFileBase}-participants.csv"`);
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.status(200).send(csvBody);
  } catch {
    return res.status(500).json({ message: "Could not export participants to CSV." });
  }
}

module.exports = {
  buildParticipantQuery,
  escapeCsvCell,
  escapeRegexLiteral,
  exportEventParticipantsCsvController,
  getEventAnalyticsController,
  listEventParticipantsController,
};
