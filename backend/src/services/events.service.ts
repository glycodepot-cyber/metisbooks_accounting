import { prisma } from "../lib/prisma.js";
import type { SyncEvent, Prisma } from "@prisma/client";

export interface ListEventsFilters {
  tenantId?: string;
  status?: string;
  eventType?: string;
  limit?: number;
  offset?: number;
}

export interface ListEventsResult {
  events: SyncEvent[];
  total: number;
  limit: number;
  offset: number;
}

export interface EventMetrics {
  counts: Record<string, number>;
  oldestPendingAgeMs: number | null;
}

export const eventsService = {
  async listEvents(filters: ListEventsFilters): Promise<ListEventsResult> {
    const limit = Math.min(filters.limit ?? 25, 100);
    const offset = filters.offset ?? 0;

    const where: Prisma.SyncEventWhereInput = {};
    if (filters.tenantId) {
      where.installation = { tenantId: filters.tenantId };
    }
    if (filters.status) where.status = filters.status as SyncEvent["status"];
    if (filters.eventType) where.eventType = filters.eventType;

    const [events, total] = await Promise.all([
      prisma.syncEvent.findMany({
        where,
        orderBy: { receivedAt: "desc" },
        take: limit,
        skip: offset,
      }),
      prisma.syncEvent.count({ where }),
    ]);

    return { events, total, limit, offset };
  },

  async getEventById(id: string, tenantId: string): Promise<SyncEvent | null> {
    return prisma.syncEvent.findFirst({
      where: {
        id,
        installation: { tenantId },
      },
    });
  },

  async getMetrics(tenantId: string): Promise<EventMetrics> {
    const where: Prisma.SyncEventWhereInput = {
      installation: { tenantId },
    };

    const grouped = await prisma.syncEvent.groupBy({
      by: ["status"],
      where,
      _count: { id: true },
    });

    const counts: Record<string, number> = {};
    for (const row of grouped) {
      counts[row.status] = row._count.id;
    }

    const oldestPending = await prisma.syncEvent.findFirst({
      where: { ...where, status: "pending" },
      orderBy: { receivedAt: "asc" },
      select: { receivedAt: true },
    });

    const oldestPendingAgeMs = oldestPending
      ? Date.now() - oldestPending.receivedAt.getTime()
      : null;

    return { counts, oldestPendingAgeMs };
  },
};
