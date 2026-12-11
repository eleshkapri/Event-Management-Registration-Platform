const mongoose = require("mongoose");

const organizationSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Organization name is required"],
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    email: {
      type: String,
      required: [true, "Organization email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 120,
    },
    phone: {
      type: String,
      required: [true, "Phone number is required"],
      trim: true,
      maxlength: 40,
    },
    password: {
      type: String,
      required: [true, "Password is required"],
      select: false,
    },
    logoUrl: {
      type: String,
      default: "",
      trim: true,
      maxlength: 1024,
    },
    description: {
      type: String,
      required: [true, "Organization description is required"],
      trim: true,
      maxlength: 1000,
    },
    role: {
      type: String,
      enum: ["org", "admin"],
      default: "org",
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.password;
        delete ret.__v;
        return ret;
      },
    },
  }
);

const Organization = mongoose.model("organizations", organizationSchema);

module.exports = Organization;
