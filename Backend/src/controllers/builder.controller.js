const { deleteUploadedFile } = require("../middlewares/upload.middleware");
const { landingPageUpdateSchema } = require("../validators/builder.validator");
const { serializeEventWithCategories } = require("./event.controller");

async function updateLandingPageController(req, res) {
  try {
    const parsed = landingPageUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.issues[0]?.message || "Invalid landing page configuration.",
      });
    }

    const {
      templateId,
      themeColorId,
      fontId,
      heroHeadline,
      heroSubheadline,
      highlights,
      sections,
      bannerUrl,
      logoUrl,
      galleryImages,
    } = parsed.data;

    const event = req.event;
    const staleFiles = [];

    if (bannerUrl && bannerUrl !== event.bannerUrl && event.bannerUrl?.startsWith("/uploads/")) {
      staleFiles.push(event.bannerUrl);
    }
    if (logoUrl !== undefined && logoUrl !== event.logoUrl && event.logoUrl?.startsWith("/uploads/")) {
      staleFiles.push(event.logoUrl);
    }
    if (galleryImages) {
      const nextSet = new Set(galleryImages);
      for (const oldImg of event.galleryImages || []) {
        if (oldImg?.startsWith("/uploads/") && !nextSet.has(oldImg)) {
          staleFiles.push(oldImg);
        }
      }
    }

    event.landingPageConfig = {
      templateId,
      themeColorId,
      fontId,
      heroHeadline,
      heroSubheadline,
      highlights,
      sections,
    };

    if (bannerUrl !== undefined) event.bannerUrl = bannerUrl;
    if (logoUrl !== undefined) event.logoUrl = logoUrl;
    if (galleryImages !== undefined) event.galleryImages = galleryImages;

    event.markModified("landingPageConfig");
    await event.save();
    await Promise.all(staleFiles.map((url) => deleteUploadedFile(url, req.organization._id)));

    const serialized = await serializeEventWithCategories(event);
    return res.status(200).json({
      message: "Landing page layout & styles saved.",
      event: serialized,
    });
  } catch {
    return res.status(500).json({ message: "Could not save landing page configuration." });
  }
}

module.exports = { updateLandingPageController };
