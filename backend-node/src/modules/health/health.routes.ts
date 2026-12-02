import { Router } from "express";
import { HealthController } from "./health.controller";
import { prisma } from "../../config/db";

const router = Router();

router.get("/", HealthController.check);
router.get("/ready", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "READY" });
  } catch {
    res.status(503).json({ status: "NOT_READY" });
  }
});

export const healthRoutes = router;
