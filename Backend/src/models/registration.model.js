const mongoose = require("mongoose");

const registrationSchema = new mongoose.Schema(
  {
    registrationId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "events",
      required: true,
      index: true,
    },
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "organizations",
      required: true,
      index: true,
    },
    ticketCategoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ticketCategories",
      required: true,
    },
    ticketCategoryName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    participantName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    participantNameNormalized: {
      type: String,
      lowercase: true,
      trim: true,
      maxlength: 120,
    },
    participantEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 120,
    },
    participantPhone: {
      type: String,
      default: "—",
      trim: true,
      maxlength: 40,
    },
    participantPhoneNormalized: {
      type: String,
      trim: true,
      maxlength: 24,
    },
    submittedData: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    status: {
      type: String,
      enum: ["confirmed", "cancelled"],
      default: "confirmed",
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

registrationSchema.index({ organizationId: 1, createdAt: -1 });
registrationSchema.index({ eventId: 1, participantEmail: 1 });
registrationSchema.index({ eventId: 1, status: 1, participantEmail: 1 });
registrationSchema.index({ eventId: 1, status: 1, participantPhoneNormalized: 1 });
registrationSchema.index({ eventId: 1, status: 1, participantNameNormalized: 1 });

const Registration = mongoose.model("registrations", registrationSchema);

module.exports = Registration;
