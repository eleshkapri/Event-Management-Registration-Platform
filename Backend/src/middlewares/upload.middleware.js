const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");
const { detectImageExtension } = require("../utils/security");

const UPLOAD_ROOT = path.resolve(process.cwd(), process.env.UPLOAD_DIR || "uploads");
const ALLOWED_MIME_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const ALLOWED_EXT_RE = /\.(png|jpe?g|webp)$/i;

function imageFileFilter(_req, file, cb) {
  if (!ALLOWED_MIME_TYPES.has(file.mimetype) || !ALLOWED_EXT_RE.test(file.originalname || "")) {
    const err = new Error("Only PNG, JPG, and WebP images are permitted.");
    err.statusCode = 400;
    return cb(err);
  }
  return cb(null, true);
}

const singleUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 3 * 1024 * 1024,
    files: 1,
  },
  fileFilter: imageFileFilter,
});

const mediaBatchUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 3 * 1024 * 1024,
    files: 6,
  },
  fileFilter: imageFileFilter,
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

async function saveValidatedImageBatch(files = []) {
  const saved = [];
  try {
    for (const file of files) {
      const stored = await saveValidatedImage(file);
      if (stored) saved.push(stored);
    }
    return saved;
  } catch (err) {
    await Promise.all(saved.map((item) => deleteUploadedFile(item.publicUrl)));
    throw err;
  }
}

function wrapMulterMiddleware(middleware) {
  return (req, res, next) => {
    middleware(req, res, (err) => {
      if (!err) return next();
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(413).json({ message: "Each image must be 3 MB or less." });
      }
      if (err.code === "LIMIT_FILE_COUNT" || err.code === "LIMIT_UNEXPECTED_FILE") {
        return res.status(400).json({ message: "Too many files or invalid upload field name." });
      }
      return res.status(err.statusCode || 400).json({ message: err.message || "Invalid image upload." });
    });
  };
}

function handleOptionalImageUpload(fieldName = "logo") {
  return wrapMulterMiddleware(singleUpload.single(fieldName));
}

const handleMediaUpload = wrapMulterMiddleware(
  mediaBatchUpload.fields([
    { name: "image", maxCount: 1 },
    { name: "images", maxCount: 6 },
  ])
);

module.exports = {
  UPLOAD_ROOT,
  handleOptionalImageUpload,
  handleMediaUpload,
  saveValidatedImage,
  saveValidatedImageBatch,
  deleteUploadedFile,
};
