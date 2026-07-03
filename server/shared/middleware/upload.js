import multer from "multer";
import { CloudinaryStorage } from "multer-storage-cloudinary";
import cloudinary from "../config/cloudinary.js";

// ─── FUEL RECEIPT UPLOADER ────────────────────────────────────────────────────
const receiptStorage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder:          "crms/fuel-receipts",
    allowed_formats: ["jpg", "jpeg", "png", "webp", "pdf"],
    transformation:  [{ quality: "auto", fetch_format: "auto" }],
  },
});

export const uploadReceipts = multer({
  storage: receiptStorage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB per file
  fileFilter: (req, file, cb) => {
    const allowed = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Only JPG, PNG, WEBP, and PDF files are allowed"), false);
    }
  },
}).array("receipts", 5); // up to 5 files, field name: "receipts"

// ─── GENERIC SINGLE IMAGE (reusable for other modules) ───────────────────────
const imageStorage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder:          "crms/general",
    allowed_formats: ["jpg", "jpeg", "png", "webp"],
    transformation:  [{ quality: "auto", fetch_format: "auto" }],
  },
});

export const uploadSingleImage = multer({
  storage: imageStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
}).single("image");
