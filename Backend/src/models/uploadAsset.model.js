const mongoose = require("mongoose");

const uploadAssetSchema = new mongoose.Schema(
  {
    filename: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "organizations",
      index: true,
    },
  },
  { timestamps: true }
);

const UploadAsset = mongoose.model("uploadAssets", uploadAssetSchema);

module.exports = UploadAsset;
