import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import { listEvents, getEvent, getMetrics } from "../controllers/events.controller.js";

export const eventsRouter = Router();

// All events routes require auth
eventsRouter.use(requireAuth);

eventsRouter.get("/metrics", getMetrics);
eventsRouter.get("/", listEvents);
eventsRouter.get("/:id", getEvent);
