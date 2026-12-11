const mongoose = require("mongoose");

const eventSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "organizations",
      required: true,
      index: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 120,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2500,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    date: {
      type: String,
      required: true,
      trim: true,
    },
    startTime: {
      type: String,
      required: true,
      trim: true,
    },
    endTime: {
      type: String,
      required: true,
      trim: true,
    },
    mode: {
      type: String,
      enum: ["offline", "online", "hybrid"],
      default: "offline",
    },
    venue: {
      type: String,
      default: "",
      trim: true,
      maxlength: 240,
    },
    meetingLink: {
      type: String,
      default: "",
      trim: true,
      maxlength: 1024,
    },
    organizerDetails: {
      type: String,
      default: "",
      trim: true,
      maxlength: 200,
    },
    contactEmail: {
      type: String,
      default: "",
      trim: true,
      maxlength: 120,
    },
    contactPhone: {
      type: String,
      default: "",
      trim: true,
      maxlength: 40,
    },
    bannerUrl: {
      type: String,
      default: "/images/hero-auditorium.jpg",
      trim: true,
      maxlength: 1024,
    },
    logoUrl: {
      type: String,
      default: "",
      trim: true,
      maxlength: 1024,
    },
    galleryImages: {
      type: [String],
      default: [],
    },
    promoVideoUrl: {
      type: String,
      default: "",
      trim: true,
      maxlength: 1024,
    },
    status: {
      type: String,
      enum: ["draft", "published", "closed", "cancelled", "takedown"],
      default: "draft",
      index: true,
    },
    registrationStartDate: {
      type: String,
      default: "",
    },
    registrationEndDate: {
      type: String,
      default: "",
    },
    maxCapacity: {
      type: Number,
      required: true,
      min: 1,
      default: 150,
    },
    claimedCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    landingPageConfig: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    formFields: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

eventSchema.index({ organizationId: 1, date: 1 });
eventSchema.index({ organizationId: 1, status: 1 });
eventSchema.index({ createdAt: -1 });

const Event = mongoose.model("events", eventSchema);

module.exports = Event;
