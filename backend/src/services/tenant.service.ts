import { prisma } from "../lib/prisma.js";
import { AppError } from "../middleware/error.middleware.js";

export const tenantService = {
  async getStatus(tenantId: string) {
    const installation = await prisma.installation.findUnique({
      where: { tenantId },
      select: {
        id: true,
        tenantId: true,
        status: true,
        installedAt: true,
        updatedAt: true,
      },
    });

    if (!installation) {
      throw new AppError(404, "No installation found for this tenant", "NOT_FOUND");
    }

    return installation;
  },
};

