import express from "express";
import { getAuditLogs } from "./audit.controller.js";
import { protect, checkPermission } from "../../middleware/auth.js";

const router = express.Router();

// Admin only — paginated
// ?module=bookings&actor=userId&startDate=2026-01-01&endDate=2026-12-31&page=1&limit=50
router.get("/", protect, checkPermission("audit", "view"), getAuditLogs);

export default router;
