import { insertReport } from "../models/reports.model.js";
import {z} from 'zod';

const filtrosReportesSchema = z.object({
    status: z.enum(['pending', 'resolved']).default('pending'),
    targetType: z.enum(['article', 'user', 'conversation']).default('article'),
    page: z.coerce.number().int().min(1).max(1000000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20)
});


export async function createReport(req, res) {
    await insertReport(req.body, req.auth.userId);
    res.status(201).json({ report: "Reporte creado" });
}