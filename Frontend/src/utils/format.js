/**
 * Extracts First + Last initials for speakers and organizations (e.g. "Priya Nair" -> "PN").
 */
export function getPersonInitials(name, fallback = "EC") {
  const words = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) return fallback;
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

/**
 * Formats ISO date string (YYYY-MM-DD) into human-readable date copy.
 */
export function formatEventDate(dateStr, { short = false } = {}) {
  if (!dateStr) return "Date TBA";
  const parts = String(dateStr).split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;

  const dateObj = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  if (Number.isNaN(dateObj.getTime())) return dateStr;

  return new Intl.DateTimeFormat("en-US", {
    weekday: short ? "short" : "long",
    month: short ? "short" : "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(dateObj);
}

/**
 * Extracts calendar-leaf display parts (e.g. { month: "FEB", day: "18", weekday: "Thursday" }).
 */
export function getCalendarParts(dateStr) {
  if (!dateStr) return { month: "TBA", day: "--", weekday: "Date to be announced" };
  const parts = String(dateStr).split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return { month: "EVT", day: "--", weekday: dateStr };
  }
  const dateObj = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return {
    month: new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" })
      .format(dateObj)
      .toUpperCase(),
    day: String(parts[2]).padStart(2, "0"),
    weekday: formatEventDate(dateStr),
  };
}

/**
 * Converts 24-hour "09:30" into "9:30 AM".
 */
export function formatTime12h(timeStr) {
  if (!timeStr || !String(timeStr).includes(":")) return timeStr || "";
  const [hRaw, mRaw] = String(timeStr).split(":");
  const h = Number(hRaw);
  const m = Number(mRaw);
  if (Number.isNaN(h) || Number.isNaN(m)) return timeStr;
  const suffix = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 || 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function formatTimeRange(startTime, endTime, tz = "IST") {
  const start = formatTime12h(startTime);
  const end = formatTime12h(endTime);
  if (!start) return "Time TBA";
  return end ? `${start} – ${end} ${tz}` : `${start} ${tz}`;
}

/**
 * Splits a venue string into primary venue name and locality line.
 */
export function splitVenueDisplay(venueStr, mode = "offline") {
  if (mode === "online") {
    return { primary: "Online Live Stream", secondary: "Access link sent upon registration" };
  }
  const clean = String(venueStr || "").trim();
  if (mode === "hybrid") {
    if (!clean) return { primary: "Hybrid Event Venue & Stream", secondary: "In-person venue & online stream" };
    const idx = clean.indexOf(",");
    if (idx === -1) return { primary: clean, secondary: "Hybrid (In-person & Online)" };
    return {
      primary: clean.slice(0, idx).trim(),
      secondary: `${clean.slice(idx + 1).trim()} • Plus Online Stream`,
    };
  }
  if (!clean) return { primary: "Venue To Be Announced", secondary: "Location details updated soon" };
  const idx = clean.indexOf(",");
  if (idx === -1) return { primary: clean, secondary: "In-person venue" };
  return {
    primary: clean.slice(0, idx).trim(),
    secondary: clean.slice(idx + 1).trim(),
  };
}
