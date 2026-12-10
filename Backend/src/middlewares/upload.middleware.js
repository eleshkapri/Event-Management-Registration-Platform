const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");
const { detectImageExtension } = require("../utils/security");

const UPLOAD_ROOT = path.resolve(process.cwd(), process.env.UPLOAD_DIR || "uploads");
const ALLOWED_MIME_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const ALLOWED_EXT_RE = /\.(png|jpe?g|webp)$/i;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 3 * 1024 * 1024,
    files: 1,
  },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype) || !ALLOWED_EXT_RE.test(file.originalname || "")) {
      const err = new Error("Only PNG, JPG, and WebP images are permitted.");
      err.statusCode = 400;
      return cb(err);
    }
    return cb(null, true);
  },
});

async function saveValidatedImage(file) {
  if (!file || !file.buffer) return null;
  const ext = detectImageExtension(file.buffer);
  if (!ext) {
    const err = new Error("Uploaded file content does not match a valid PNG, JPG, or WebP image.");
    err.statusCode = 400;
    throw err;
  }
  await fs.promises.mkdir(UPLOAD_ROOT, { recursive: true });
  const filename = `${crypto.randomUUID()}${ext}`;
  const fullPath = path.join(UPLOAD_ROOT, filename);
  await fs.promises.writeFile(fullPath, file.buffer);
  return { filename, publicUrl: `/uploads/${filename}`, fullPath };
}

async function deleteUploadedFile(publicUrlOrPath) {
  if (!publicUrlOrPath || !String(publicUrlOrPath).startsWith("/uploads/")) return;
  const cleanName = path.basename(String(publicUrlOrPath));
  const fullPath = path.join(UPLOAD_ROOT, cleanName);
  try {
    await fs.promises.unlink(fullPath);
  } catch {
    // ignore missing file cleanup
  }
}

function handleOptionalImageUpload(fieldName = "logo") {
  const middleware = upload.single(fieldName);
  return (req, res, next) => {
    middleware(req, res, (err) => {
      if (!err) return next();
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(413).json({ message: "Image size must be 3 MB or less." });
      }
      return res.status(err.statusCode || 400).json({ message: err.message || "Invalid image upload." });
    });
  };
}

module.exports = {
  UPLOAD_ROOT,
  handleOptionalImageUpload,
  saveValidatedImage,
  deleteUploadedFile,
};
