import { insertReport } from "../models/reports.model.js";

export async function createReport(req, res) {
    const result = await insertReport(req.body.targetId, req.auth.userId, req.body.reason);
    res.status(201).json({
        report: {
            id: Number(result.insertId),
            articleId: req.body.targetId,
            status: 'pendiente',
        },
    });
}
