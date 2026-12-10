const bcrypt = require("bcryptjs");
const Event = require("../models/event.model");
const Organization = require("../models/organization.model");
const Registration = require("../models/registration.model");
const TicketCategory = require("../models/ticketCategory.model");

async function seedNorthstarPortfolio(orgId) {
  const existingEvents = await Event.countDocuments({ organizationId: orgId });
  if (existingEvents > 0) return;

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
      sections: [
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
      ],
    },
    formFields: [
      { id: "fld_name", label: "Full Name", type: "short_text", required: true, placeholder: "e.g. Rohan Deshpande", options: [] },
      { id: "fld_email", label: "Email Address", type: "email", required: true, placeholder: "you@domain.com", options: [] },
      { id: "fld_phone", label: "Phone Number", type: "phone", required: true, placeholder: "+91 98114 52980", options: [] },
    ],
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
      registeredCount: 84,
      order: 0,
    },
    {
      eventId: techfest._id,
      name: "Student Pass",
      description: "Complimentary pass for university and college students (bring valid student ID).",
      quantity: 90,
      registeredCount: 62,
      order: 1,
    },
    {
      eventId: techfest._id,
      name: "VIP / Speaker Guest",
      description: "Priority front-row seating, speaker lunch roundtable, and printed summit handbook.",
      quantity: 40,
      registeredCount: 28,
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
      submittedData: { "Full Name": "Devansh Malhotra" },
      createdAt: new Date("2026-10-10T16:12:00Z"),
    },
  ]);
}

async function seedDemoOrganization() {
  if (process.env.NODE_ENV === "production") return;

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
}

module.exports = { seedDemoOrganization, seedNorthstarPortfolio };
