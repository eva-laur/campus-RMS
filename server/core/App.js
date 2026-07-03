import express from "express";
import cors from "cors";
import plugins from "./PluginRegistry.js";
import { auditLogger } from "../middleware/auditLogger.js";

// Side-effect import: registers the eventBus listeners that turn booking
// events (created/approved/rejected/checkedOut/overdue) into Notification
// documents. Must happen before the app starts accepting requests.
import "../modules/notifications/notifications.listeners.js";

const app = express();

// ✅ ADD THIS (CRITICAL)
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Configurable via CORS_ORIGINS (comma-separated) in .env — defaults cover
// the common Vite/TanStack Start dev ports (5173, 3000). Set this explicitly
// in production to your real client URL
const allowedOrigins = (process.env.CORS_ORIGINS || "http://localhost:8080,http://localhost:5000")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  })
);

app.use(auditLogger);

// routes
plugins.forEach((plugin) => {
  app.use(plugin.path, plugin.router);
});

export default app;