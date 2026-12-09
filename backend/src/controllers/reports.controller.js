import { insertReport } from "../models/reports.model.js";

export async function createReport(req, res) {
    await insertReport(req.body, req.auth.userId);
    res.status(201).json({ report: "Reporte creado" });
}