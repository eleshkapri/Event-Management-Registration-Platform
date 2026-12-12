const bcrypt = require("bcryptjs");
const Event = require("../models/event.model");
const Organization = require("../models/organization.model");
const Registration = require("../models/registration.model");
const TicketCategory = require("../models/ticketCategory.model");

const TECHFEST_FULL_SECTIONS = [
  {
    id: "sec_about",
    type: "about",
    title: "About the Event",
    enabled: true,
    data: {
      summary:
        "TechFest 2027 focuses on how real engineering teams design reliable data schemas, enforce access control on the server, and build accessible web interfaces without unnecessary complexity.",
      callouts: [
        "6 deep-dive talks from practicing staff and principal engineers",
        "Interactive database schema and API review clinic",
        "Free entry with transparent per-category seat caps",
      ],
    },
  },
  {
    id: "sec_schedule",
    type: "schedule",
    title: "Event Schedule",
    enabled: true,
    data: {
      items: [
        { time: "09:30 AM", title: "Attendee Check-In & QR Pass Verification", track: "Main Atrium", speaker: "Volunteer Desk" },
        { time: "10:15 AM", title: "Opening Keynote: Designing Resilient Full-Stack Platforms", track: "Stein Auditorium", speaker: "Priya Nair" },
        { time: "11:45 AM", title: "Concurrency-Safe Seat Reservations in MongoDB", track: "Hall B", speaker: "Siddharth Kulkarni" },
        { time: "01:00 PM", title: "Community Lunch & Engineering Roundtable", track: "Courtyard Lounge", speaker: "All Speakers" },
        { time: "02:15 PM", title: "Accessible Design Systems & Fluid Web Motion", track: "Studio 2", speaker: "Neha Deshmukh" },
        { time: "04:00 PM", title: "Architecture Q&A Panel and Closing Remarks", track: "Stein Auditorium", speaker: "Full Panel" },
      ],
    },
  },
  {
    id: "sec_speakers",
    type: "speakers",
    title: "Speakers & Guests",
    enabled: true,
    data: {
      items: [
        {
          name: "Priya Nair",
          role: "Principal Software Engineer at PayGrid",
          bio: "Leads distributed checkout architecture and high-availability merchant onboarding systems.",
        },
        {
          name: "Siddharth Kulkarni",
          role: "Staff Backend Architect at CloudPulse",
          bio: "Specializes in MongoDB indexing, atomic concurrency control, and server-side access design.",
        },
        {
          name: "Neha Deshmukh",
          role: "Design Systems Lead at MetricFlow",
          bio: "Focuses on responsive CSS architecture, contrast accessibility, and web performance engineering.",
        },
      ],
    },
  },
  {
    id: "sec_sponsors",
    type: "sponsors",
    title: "Community Sponsors",
    enabled: true,
    data: {
      items: [
        { name: "Delhi OSS Guild", tier: "Community Partner" },
        { name: "CloudPulse Labs", tier: "Infrastructure Partner" },
        { name: "CampusDevs India", tier: "Student Outreach" },
        { name: "BuildLog Press", tier: "Media Partner" },
      ],
    },
  },
  {
    id: "sec_venue",
    type: "venue",
    title: "Venue Details",
    enabled: true,
    data: {
      venueName: "India Habitat Centre (Stein Auditorium)",
      address: "Lodhi Road, Near Jor Bagh Metro Station, New Delhi 110003",
      instructions: "Entry opens at 09:00 AM via Gate 3. Please carry your Registration ID and a photo ID.",
    },
  },
  {
    id: "sec_faqs",
    type: "faqs",
    title: "Frequently Asked Questions",
    enabled: true,
    data: {
      items: [
        {
          q: "Is there any registration fee?",
          a: "No. Every ticket category (General Admission, Student Pass, and VIP Guest) is completely free.",
        },
        {
          q: "How do I get my entry pass after submitting the form?",
          a: "Right after registering, you receive a unique Registration ID, a confirmation email, and a downloadable QR ticket pass.",
        },
        {
          q: "What happens if a ticket category fills up?",
          a: "Once a category hits its seat limit or the registration deadline passes, that tier automatically closes to prevent overbooking.",
        },
      ],
    },
  },
  {
    id: "sec_contact",
    type: "contact",
    title: "Contact Information",
    enabled: true,
    data: {
      organizer: "Northstar Engineering Forum",
      email: "techfest@northstarforum.in",
      phone: "+91 98114 52980",
      hours: "Mon–Sat, 10:00 AM – 6:30 PM IST",
    },
  },
];

const TECHFEST_FULL_FORM_FIELDS = [
  { id: "fld_name", label: "Full Name", type: "short_text", required: true, placeholder: "e.g. Rohan Deshpande", options: [] },
  { id: "fld_email", label: "Email Address", type: "email", required: true, placeholder: "you@domain.com", options: [] },
  { id: "fld_phone", label: "Phone Number", type: "phone", required: true, placeholder: "+91 98114 52980", options: [] },
  { id: "fld_college", label: "College / Company", type: "short_text", required: true, placeholder: "University or employer name", options: [] },
  {
    id: "fld_role",
    label: "Current Track",
    type: "dropdown",
    required: true,
    placeholder: "Select your primary track",
    options: ["Student / Fresher", "Frontend Developer", "Backend / Full-Stack", "Product Designer"],
  },
  {
    id: "fld_pref",
    label: "Afternoon Session Preference",
    type: "radio",
    required: false,
    placeholder: "",
    options: ["Systems & Backend Track", "UI & Accessibility Track", "Open Q&A Panel"],
  },
  {
    id: "fld_notes",
    label: "Topics or Questions for Speakers",
    type: "long_text",
    required: false,
    placeholder: "Optional question you would like addressed during the Q&A...",
    options: [],
  },
];

async function ensureCloudApiForumSeeded(orgId) {
  const existing = await Event.exists({ organizationId: orgId, slug: "cloud-api-forum-2027" });
  if (existing) return null;

  const forum = await Event.create({
    organizationId: orgId,
    slug: "cloud-api-forum-2027",
    name: "Full-Stack Cloud & API Engineering Forum 2027",
    description:
      "Focused single-day hybrid forum covering zero-downtime REST API evolution, Redis caching strategies, MongoDB indexing, and responsive UI architecture.",
    category: "Engineering Forum",
    date: "2027-04-16",
    startTime: "10:00",
    endTime: "16:30",
    mode: "hybrid",
    venue: "Bengaluru International Centre, Indiranagar",
    meetingLink: "https://meet.northstarforum.in/cloud-api-forum-2027",
    organizerDetails: "Northstar Engineering Forum — Bengaluru Chapter",
    contactEmail: "cloudforum@northstarforum.in",
    contactPhone: "+91 98450 61209",
    bannerUrl: "/images/workshop-table.jpg",
    galleryImages: ["/images/hero-auditorium.jpg"],
    status: "published",
    registrationStartDate: "2026-12-01T00:00",
    registrationEndDate: "2027-04-15T23:59",
    maxCapacity: 81,
    claimedCount: 0,
    landingPageConfig: {
      templateId: "summit-split",
      themeColorId: "teal",
      fontId: "jakarta",
      heroHeadline: "Full-Stack Cloud & API Engineering Forum 2027",
      heroSubheadline:
        "Join 81 practicing backend architects, API designers, and frontend engineers in Bengaluru or online for deep technical workshops.",
      highlights: [
        "Hybrid format: Indiranagar auditorium + live stream",
        "81 complimentary passes across Builder & Student tiers",
        "Instant QR check-in pass & speaker architecture clinic",
      ],
      sections: [
        {
          id: "sec_about",
          type: "about",
          title: "About the Forum",
          enabled: true,
          data: {
            summary:
              "Designed for hands-on builders shipping production MERN and distributed Node.js systems—zero vendor pitches, just real post-mortems and code patterns.",
            callouts: [
              "5 focused architecture talks with live code walkthroughs",
              "Latency & MongoDB index review workshop",
              "Hybrid Q&A open to both on-site and remote attendees",
            ],
          },
        },
        {
          id: "sec_schedule",
          type: "schedule",
          title: "Forum Agenda",
          enabled: true,
          data: {
            items: [
              { time: "10:00 AM", title: "Badge Verification & Welcome Coffee", track: "Main Lobby", speaker: "Northstar Volunteers" },
              { time: "10:30 AM", title: "Keynote: Designing Multi-Tenant APIs Without Data Leaks", track: "Main Auditorium", speaker: "Arjun Krishnan" },
              { time: "12:00 PM", title: "Atomic Concurrency & Idempotency Patterns in MongoDB", track: "Track B", speaker: "Rhea Sengupta" },
              { time: "02:30 PM", title: "Fast React Bundles & Accessible Design Tokens", track: "Studio Hall", speaker: "Karthik Nair" },
            ],
          },
        },
        {
          id: "sec_venue",
          type: "venue",
          title: "Venue & Stream Access",
          enabled: true,
          data: {
            venueName: "Bengaluru International Centre (Main Hall) & Livestream",
            address: "7th Main Rd, Stage 2, Domlur / Indiranagar, Bengaluru 560071",
            instructions: "In-person check-in opens at 09:30 AM; online livestream details unlock via your verified pass.",
          },
        },
        {
          id: "sec_contact",
          type: "contact",
          title: "Contact Information",
          enabled: true,
          data: {
            organizer: "Northstar Engineering Forum — Bengaluru",
            email: "cloudforum@northstarforum.in",
            phone: "+91 98450 61209",
            hours: "Mon–Sat, 10:00 AM – 6:30 PM IST",
          },
        },
      ],
    },
    formFields: [
      { id: "fld_cf_name", label: "Full Name", type: "short_text", required: true, placeholder: "e.g. Ananya Sharma", options: [] },
      { id: "fld_cf_email", label: "Email Address", type: "email", required: true, placeholder: "you@domain.com", options: [] },
      { id: "fld_cf_phone", label: "Phone Number", type: "phone", required: true, placeholder: "+91 98450 61209", options: [] },
      { id: "fld_cf_org", label: "Company / College", type: "short_text", required: true, placeholder: "Your company or university", options: [] },
      {
        id: "fld_cf_mode",
        label: "Attendance Mode",
        type: "radio",
        required: true,
        placeholder: "",
        options: ["In-Person (Bengaluru)", "Remote Livestream"],
      },
    ],
  });

  await TicketCategory.insertMany([
    {
      eventId: forum._id,
      name: "Builder Pass",
      description: "Full access to engineering talks, architecture clinics, and networking.",
      quantity: 50,
      registeredCount: 0,
      order: 0,
    },
    {
      eventId: forum._id,
      name: "Student Innovator Pass",
      description: "Reserved complimentary seats for college builders and open-source contributors.",
      quantity: 31,
      registeredCount: 0,
      order: 1,
    },
  ]);

  return forum;
}

async function ensureObservabilityUpcomingSeeded(orgId) {
  const existing = await Event.exists({
    organizationId: orgId,
    slug: "observability-devops-summit-2027",
  });
  if (existing) return null;

  const upcomingSummit = await Event.create({
    organizationId: orgId,
    slug: "observability-devops-summit-2027",
    name: "Systems Observability & DevOps Summit 2027",
    description:
      "Upcoming engineering summit exploring distributed tracing, production incident response, and automated rollout safety. Ticket registrations open soon.",
    category: "Summit",
    date: "2027-05-18",
    startTime: "10:00",
    endTime: "16:30",
    mode: "offline",
    venue: "T-Hub Phase 2, Raidurgam, Hyderabad",
    meetingLink: "",
    organizerDetails: "Northstar Engineering Forum — Hyderabad Chapter",
    contactEmail: "devops@northstarforum.in",
    contactPhone: "+91 98450 61209",
    bannerUrl: "/images/hero-auditorium.jpg",
    status: "published",
    registrationStartDate: "2027-03-15T09:00",
    registrationEndDate: "2027-05-17T23:59",
    maxCapacity: 120,
    claimedCount: 0,
    landingPageConfig: {
      templateId: "editorial-warm",
      themeColorId: "ocean",
      fontId: "jakarta",
      heroHeadline: "Systems Observability & DevOps Summit 2027",
      heroSubheadline:
        "Join 120 platform and site reliability engineers in Hyderabad this May. Free ticket registration opens March 15, 2027.",
      highlights: [
        "Registrations open Mar 15, 2027 (Coming Soon)",
        "Deep dives into OpenTelemetry & incident postmortems",
        "120 complimentary seats across 2 tiers",
      ],
      sections: [
        {
          id: "sec_obs_about",
          type: "about",
          title: "About the Summit",
          enabled: true,
          data: {
            summary:
              "Designed for backend and reliability teams building predictable systems, structured telemetry, and fast rollback pipelines.",
            callouts: [
              "Registration opens March 15, 2027 at 9:00 AM",
              "Real-world outage simulation workshops",
              "Zero entry fee with transparent seat limits",
            ],
          },
        },
        {
          id: "sec_obs_venue",
          type: "venue",
          title: "Venue Details",
          enabled: true,
          data: {
            venueName: "T-Hub Phase 2 Main Auditorium",
            address: "1/C, 83/1, Raidurgam Panmaktha, Hyderabad 500081",
            instructions: "Registration passes open on March 15, 2027.",
          },
        },
        {
          id: "sec_obs_contact",
          type: "contact",
          title: "Contact Information",
          enabled: true,
          data: {
            organizer: "Northstar Engineering Forum — Hyderabad",
            email: "devops@northstarforum.in",
            phone: "+91 98450 61209",
            hours: "Mon–Sat, 10:00 AM – 6:30 PM IST",
          },
        },
      ],
    },
    formFields: [
      { id: "fld_obs_name", label: "Full Name", type: "short_text", required: true, placeholder: "Your full name", options: [] },
      { id: "fld_obs_email", label: "Email Address", type: "email", required: true, placeholder: "you@domain.com", options: [] },
      { id: "fld_obs_phone", label: "Phone Number", type: "phone", required: true, placeholder: "+91 98450 61209", options: [] },
      { id: "fld_obs_org", label: "Organization / University", type: "short_text", required: true, placeholder: "Company or campus name", options: [] },
    ],
  });

  await TicketCategory.insertMany([
    {
      eventId: upcomingSummit._id,
      name: "Early Access Pass",
      description: "Full summit track access once tickets go live.",
      quantity: 80,
      registeredCount: 0,
      order: 0,
    },
    {
      eventId: upcomingSummit._id,
      name: "Student Pass",
      description: "Reserved seats for college students (opens Mar 15, 2027).",
      quantity: 40,
      registeredCount: 0,
      order: 1,
    },
  ]);

  return upcomingSummit;
}

async function seedNorthstarPortfolio(orgId) {
  const existingEvents = await Event.countDocuments({ organizationId: orgId });
  if (existingEvents > 0) {
    const existingTechfest = await Event.findOne({ organizationId: orgId, slug: "techfest-2027" });
    if (existingTechfest) {
      let dirty = false;
      if (
        Array.isArray(existingTechfest.landingPageConfig?.sections) &&
        existingTechfest.landingPageConfig.sections.length === 1 &&
        existingTechfest.landingPageConfig.sections[0]?.id === "sec_about"
      ) {
        existingTechfest.landingPageConfig = {
          ...existingTechfest.landingPageConfig,
          sections: TECHFEST_FULL_SECTIONS,
        };
        existingTechfest.markModified("landingPageConfig");
        dirty = true;
      }
      if (
        Array.isArray(existingTechfest.formFields) &&
        existingTechfest.formFields.length === 3 &&
        existingTechfest.formFields[0]?.id === "fld_name"
      ) {
        existingTechfest.formFields = TECHFEST_FULL_FORM_FIELDS;
        existingTechfest.markModified("formFields");
        dirty = true;
      }
      const techfestTiers = await TicketCategory.find({ eventId: existingTechfest._id })
        .select("registeredCount")
        .lean();
      const tierClaimedSum = techfestTiers.reduce(
        (sum, t) => sum + (Number(t.registeredCount) || 0),
        0
      );
      if (Number(existingTechfest.claimedCount || 0) !== tierClaimedSum) {
        existingTechfest.claimedCount = tierClaimedSum;
        dirty = true;
      }
      if (dirty) {
        await existingTechfest.save();
      }
    }
    const existingBootcamp = await Event.findOne({ organizationId: orgId, slug: "mongodb-api-bootcamp-2026" });
    if (existingBootcamp && !existingBootcamp.claimedCount) {
      existingBootcamp.claimedCount = 80;
      await existingBootcamp.save();
    }
    await ensureCloudApiForumSeeded(orgId);
    await ensureObservabilityUpcomingSeeded(orgId);
    return;
  }

  const techfest = await Event.create({
    organizationId: orgId,
    slug: "techfest-2027",
    name: "TechFest 2027 — Distributed Systems & Product Summit",
    description:
      "A single-day engineering summit in New Delhi focused on practical backend architecture, relational and document database design, and responsive frontend systems.",
    category: "Tech Conference",
    date: "2027-02-18",
    startTime: "09:30",
    endTime: "17:30",
    mode: "offline",
    venue: "India Habitat Centre, Lodhi Road, New Delhi",
    meetingLink: "",
    organizerDetails: "Northstar Engineering Forum — Delhi NCR Chapter",
    contactEmail: "techfest@northstarforum.in",
    contactPhone: "+91 98114 52980",
    bannerUrl: "/images/hero-auditorium.jpg",
    galleryImages: ["/images/workshop-table.jpg"],
    status: "published",
    registrationStartDate: "2026-12-01T00:00",
    registrationEndDate: "2027-02-17T23:59",
    maxCapacity: 250,
    claimedCount: 4,
    landingPageConfig: {
      templateId: "editorial-warm",
      themeColorId: "coral",
      fontId: "jakarta",
      heroHeadline: "TechFest 2027: Practical Systems & Product Engineering",
      heroSubheadline:
        "Join 250 software engineers, university builders, and design specialists in New Delhi for a full day of architectural case studies and hands-on workshops.",
      highlights: [
        "6 deep-dive talks on systems and UI architecture",
        "Hands-on database schema and API design clinic",
        "Complimentary pass with instant QR check-in",
      ],
      sections: TECHFEST_FULL_SECTIONS,
    },
    formFields: TECHFEST_FULL_FORM_FIELDS,
  });

  const workshop = await Event.create({
    organizationId: orgId,
    slug: "web-accessibility-workshop-2027",
    name: "Modern Web UI & Accessibility Workshop",
    description:
      "Hands-on evening session covering semantic HTML forms, color contrast ratios, responsive layout grids, and lightweight CSS animations.",
    category: "Workshop",
    date: "2027-03-04",
    startTime: "16:00",
    endTime: "19:30",
    mode: "online",
    venue: "",
    meetingLink: "https://meet.northstarforum.in/web-ui-2027",
    organizerDetails: "Northstar UI Working Group",
    contactEmail: "workshops@northstarforum.in",
    contactPhone: "+91 98114 52980",
    bannerUrl: "/images/workshop-table.jpg",
    status: "draft",
    registrationStartDate: "2027-01-10T09:00",
    registrationEndDate: "2027-03-03T20:00",
    maxCapacity: 100,
    landingPageConfig: { templateId: "summit-split", themeColorId: "teal", fontId: "jakarta", sections: [] },
    formFields: [
      { id: "fld_wk_name", label: "Full Name", type: "short_text", required: true, placeholder: "Your full name", options: [] },
      { id: "fld_wk_email", label: "Email Address", type: "email", required: true, placeholder: "you@example.com", options: [] },
      { id: "fld_wk_phone", label: "Phone Number", type: "phone", required: true, placeholder: "+91 98114 52980", options: [] },
    ],
  });

  const bootcamp = await Event.create({
    organizationId: orgId,
    slug: "mongodb-api-bootcamp-2026",
    name: "Production MongoDB & API Architecture Bootcamp",
    description:
      "Autumn Bengaluru cohort covering schema design, compound indexing, JWT session security, and cloud deployment.",
    category: "Bootcamp",
    date: "2026-10-14",
    startTime: "10:00",
    endTime: "17:00",
    mode: "offline",
    venue: "91springboard, Koramangala, Bengaluru",
    organizerDetails: "Northstar Engineering Forum — Bengaluru",
    contactEmail: "bengaluru@northstarforum.in",
    contactPhone: "+91 98450 61209",
    bannerUrl: "/images/hero-auditorium.jpg",
    status: "closed",
    registrationStartDate: "2026-09-01T00:00",
    registrationEndDate: "2026-10-13T18:00",
    maxCapacity: 80,
    claimedCount: 80,
    landingPageConfig: { templateId: "editorial-warm", themeColorId: "ocean", fontId: "jakarta", sections: [] },
    formFields: [
      { id: "fld_cb_name", label: "Full Name", type: "short_text", required: true, placeholder: "", options: [] },
      { id: "fld_cb_email", label: "Email", type: "email", required: true, placeholder: "", options: [] },
      { id: "fld_cb_phone", label: "Phone", type: "phone", required: true, placeholder: "", options: [] },
    ],
  });

  const [tfGeneral, tfStudent, tfVip, , cbGen] = await TicketCategory.insertMany([
    {
      eventId: techfest._id,
      name: "General Admission",
      description: "Access to all keynote talks, technical tracks, and evening networking.",
      quantity: 120,
      registeredCount: 1,
      order: 0,
    },
    {
      eventId: techfest._id,
      name: "Student Pass",
      description: "Complimentary pass for university and college students (bring valid student ID).",
      quantity: 90,
      registeredCount: 2,
      order: 1,
    },
    {
      eventId: techfest._id,
      name: "VIP / Speaker Guest",
      description: "Priority front-row seating, speaker lunch roundtable, and printed summit handbook.",
      quantity: 40,
      registeredCount: 1,
      order: 2,
    },
    {
      eventId: workshop._id,
      name: "Live Workshop Seat",
      description: "Online session link plus starter code workbook.",
      quantity: 100,
      registeredCount: 0,
      order: 0,
    },
    {
      eventId: bootcamp._id,
      name: "General Pass",
      description: "Full-day hands-on lab pass.",
      quantity: 80,
      registeredCount: 80,
      order: 0,
    },
  ]);

  await Registration.insertMany([
    {
      registrationId: "EVT-2027-8F4A2C",
      eventId: techfest._id,
      organizationId: orgId,
      ticketCategoryId: tfGeneral._id,
      ticketCategoryName: "General Admission",
      participantName: "Aarav Kulkarni",
      participantEmail: "aarav.kulkarni@iitd.ac.in",
      participantPhone: "+91 98201 11223",
      participantPhoneNormalized: "9820111223",
      submittedData: { "Full Name": "Aarav Kulkarni", "College / Company": "IIT Delhi" },
      createdAt: new Date("2026-12-09T14:22:00Z"),
    },
    {
      registrationId: "EVT-2027-3D9B1E",
      eventId: techfest._id,
      organizationId: orgId,
      ticketCategoryId: tfStudent._id,
      ticketCategoryName: "Student Pass",
      participantName: "Sneha Nair",
      participantEmail: "sneha.nair@dtu.ac.in",
      participantPhone: "+91 99104 55321",
      participantPhoneNormalized: "9910455321",
      submittedData: { "Full Name": "Sneha Nair", "College / Company": "Delhi Technological University" },
      createdAt: new Date("2026-12-09T11:05:00Z"),
    },
    {
      registrationId: "EVT-2027-7C2E9A",
      eventId: techfest._id,
      organizationId: orgId,
      ticketCategoryId: tfVip._id,
      ticketCategoryName: "VIP / Speaker Guest",
      participantName: "Vikramaditya Rao",
      participantEmail: "vikram.rao@fintechlabs.io",
      participantPhone: "+91 97412 88901",
      participantPhoneNormalized: "9741288901",
      submittedData: { "Full Name": "Vikramaditya Rao", "College / Company": "FinTech Labs India" },
      createdAt: new Date("2026-12-08T17:40:00Z"),
    },
    {
      registrationId: "EVT-2027-5A1K4M",
      eventId: techfest._id,
      organizationId: orgId,
      ticketCategoryId: tfStudent._id,
      ticketCategoryName: "Student Pass",
      participantName: "Meera Joshi",
      participantEmail: "meera.joshi@nsut.ac.in",
      participantPhone: "+91 96543 77102",
      participantPhoneNormalized: "9654377102",
      submittedData: { "Full Name": "Meera Joshi", "College / Company": "NSUT New Delhi" },
      createdAt: new Date("2026-12-07T09:15:00Z"),
    },
    {
      registrationId: "EVT-2026-1P8Z6Q",
      eventId: bootcamp._id,
      organizationId: orgId,
      ticketCategoryId: cbGen._id,
      ticketCategoryName: "General Pass",
      participantName: "Devansh Malhotra",
      participantEmail: "devansh.m@gmail.com",
      participantPhone: "+91 98188 33490",
      participantPhoneNormalized: "9818833490",
      submittedData: { "Full Name": "Devansh Malhotra" },
      createdAt: new Date("2026-10-10T16:12:00Z"),
    },
  ]);

  await ensureCloudApiForumSeeded(orgId);
  await ensureObservabilityUpcomingSeeded(orgId);
}

async function seedPlatformAdmin() {
  if (process.env.DISABLE_DEV_SEED === "true") return null;

  if (process.env.NODE_ENV === "production" && process.env.ENABLE_DEMO_SEED !== "true") {
    const anyExistingAdmin = await Organization.exists({ role: "admin" });
    if (anyExistingAdmin) return null;
  }

  const adminEmail = String(process.env.ADMIN_EMAIL || "admin@eventcraft.in")
    .toLowerCase()
    .trim();
  const adminPassword = process.env.ADMIN_PASSWORD || "AdminCraft@2027";

  let adminAccount = await Organization.findOne({ email: adminEmail });
  if (!adminAccount) {
    const adminHash = await bcrypt.hash(adminPassword, 12);
    adminAccount = await Organization.create({
      name: "EventCraft Platform Admin",
      email: adminEmail,
      phone: "+91 98114 00001",
      password: adminHash,
      logoUrl: "",
      description:
        "Platform administration account for organization lifecycle governance, event moderation, and safety.",
      role: "admin",
      isActive: true,
    });
  }
  return adminAccount;
}

async function seedDemoOrganization() {
  if (process.env.DISABLE_DEV_SEED === "true") return;

  let demoOrg = await Organization.findOne({ email: "hello@northstarforum.in" });
  if (!demoOrg) {
    const passwordHash = await bcrypt.hash("Northstar@2027", 12);
    demoOrg = await Organization.create({
      name: "Northstar Engineering Forum",
      email: "hello@northstarforum.in",
      phone: "+91 98114 52980",
      password: passwordHash,
      logoUrl: "",
      description:
        "Community engineering collective organizing technical conferences, systems workshops, and developer summits.",
      role: "org",
      isActive: true,
    });
  }

  await seedNorthstarPortfolio(demoOrg._id);
  await seedPlatformAdmin();
}

module.exports = { seedDemoOrganization, seedNorthstarPortfolio, seedPlatformAdmin };
