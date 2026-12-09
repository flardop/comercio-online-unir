import { Router } from "express";
import { createReport } from "../controllers/reports.controller.js";
import { requireAuth } from "../auth.js";
import { validateReportData, targetExists, alreadyReported } from "../middleware/reports.middleware.js";



const router = Router();

router.post("/", requireAuth, validateReportData, alreadyReported, targetExists, createReport);

export default router;