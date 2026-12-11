export const LANDING_TEMPLATES = [
  {
    id: "editorial-warm",
    name: "Editorial Warm",
    description: "Magazine hero banner with grid cards and scroll-reveal sections",
  },
  {
    id: "summit-split",
    name: "Summit Split",
    description: "Two-column split hero with live seat badge and structured agenda",
  },
];

export const THEME_PRESETS = [
  { id: "coral", name: "Event Coral", primary: "#D64218", accent: "#FF5E30", surface: "#F5F5F0", ink: "#221D19" },
  { id: "teal", name: "Deep Teal", primary: "#0F766E", accent: "#14B8A6", surface: "#F3F8F7", ink: "#132A27" },
  { id: "ocean", name: "Ocean Blue", primary: "#0284C7", accent: "#0EA5E9", surface: "#F4F7FA", ink: "#1E293B" },
  { id: "forest", name: "Forest Pine", primary: "#15803D", accent: "#22C55E", surface: "#F4F8F5", ink: "#18291E" },
  { id: "charcoal", name: "Monochrome Ink", primary: "#221D19", accent: "#524A42", surface: "#F7F6F3", ink: "#1A1714" },
];

export const FONT_PRESETS = [
  { id: "jakarta", name: "Plus Jakarta Sans", css: "'Plus Jakarta Sans', system-ui, sans-serif" },
  { id: "inter", name: "Inter Clean UI", css: "'Inter', system-ui, sans-serif" },
  { id: "mono", name: "JetBrains Mono", css: "'JetBrains Mono', monospace" },
];

export const SECTION_LIBRARY = [
  { type: "about", label: "About the Event", description: "Story, key takeaways, and audience overview" },
  { type: "schedule", label: "Event Schedule", description: "Time-blocked sessions, tracks, and speakers" },
  { type: "speakers", label: "Speakers / Guests", description: "Featured speakers, roles, and bios" },
  { type: "sponsors", label: "Sponsors", description: "Partner organizations and tiers" },
  { type: "venue", label: "Venue Details", description: "Location, directions, or online join guide" },
  { type: "faqs", label: "FAQs", description: "Expandable attendee questions and answers" },
  { type: "contact", label: "Contact Information", description: "Organizer support email, phone, and hours" },
];

export const FIELD_TYPES = [
  { value: "short_text", label: "Short Text" },
  { value: "long_text", label: "Long Text" },
  { value: "email", label: "Email" },
  { value: "phone", label: "Phone" },
  { value: "number", label: "Number" },
  { value: "dropdown", label: "Dropdown" },
  { value: "radio", label: "Radio Choice" },
  { value: "checkbox", label: "Checkboxes" },
  { value: "date", label: "Date" },
  { value: "file", label: "File Attachment" },
];
