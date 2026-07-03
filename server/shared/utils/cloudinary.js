import { v2 as cloudinary } from "cloudinary";
import { CloudinaryStorage } from "multer-storage-cloudinary";
import multer from "multer";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key:    process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// Storage config — organise uploads by folder
const storage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: "crms/fuel-logs",
    allowed_formats: ["jpg", "jpeg", "png", "webp"],
    transformation: [{ quality: "auto", fetch_format: "auto" }],
  },
});

// Multer middleware — accept up to 3 named files
export const uploadFuelPhotos = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB per file
}).fields([
  { name: "odometerStart", maxCount: 1 },
  { name: "odometerEnd",   maxCount: 1 },
  { name: "fuelReceipt",   maxCount: 1 },
]);

export default cloudinary;
