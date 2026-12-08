const express = require("express");
const protectedRouter = express.Router();
const publicRouter = express.Router();

const google = require("./google/routes");
const {
  models: { Integration },
} = require("../models");

protectedRouter.use("/google", google.protectedRouter);
publicRouter.use("/google", google.publicRouter);

// List Integrations (Protected)
protectedRouter.get("/status", (req, res) => {
  res.json({ status: "Integrations Module Active" });
});

protectedRouter.get("/", async (req, res) => {
  try {
    const integrations = await Integration.findAll({
      where: {
        organizationId: req.tenant.id,
      },
      attributes: ["id", "type", "isActive", "settings", "updatedAt"],
    });
    res.json(integrations);
  } catch (error) {
    console.error("Error fetching integrations:", error);
    res.status(500).json({ error: "Failed to fetch integrations" });
  }
});

module.exports = { protectedRouter, publicRouter };
