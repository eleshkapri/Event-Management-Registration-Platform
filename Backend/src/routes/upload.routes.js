const { Router } = require("express");
const { authOrganization } = require("../middlewares/auth.middleware");
const { handleMediaUpload, saveValidatedImageBatch } = require("../middlewares/upload.middleware");

const uploadRouter = Router();

uploadRouter.use(authOrganization);

uploadRouter.post("/", handleMediaUpload, async (req, res) => {
  try {
    const incoming = [
      ...(req.files?.image || []),
      ...(req.files?.images || []),
    ];
    if (!incoming.length) {
      return res.status(400).json({
        message: "Please provide a PNG, JPG, or WebP image file in the 'image' or 'images' field.",
      });
    }

    const saved = await saveValidatedImageBatch(incoming, req.organization._id);
    return res.status(201).json({
      url: saved[0]?.publicUrl || "",
      filename: saved[0]?.filename || "",
      urls: saved.map((item) => item.publicUrl),
    });
  } catch (err) {
    const status = err?.statusCode && err.statusCode >= 400 && err.statusCode < 500 ? err.statusCode : 500;
    return res.status(status).json({
      message: status < 500 ? err.message : "Could not process uploaded media.",
    });
  }
});

module.exports = uploadRouter;
