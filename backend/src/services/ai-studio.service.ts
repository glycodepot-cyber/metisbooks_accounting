import { prisma } from "../lib/prisma.js";
import pino from "pino";
import { env } from "../config/env.js";

const logger = pino({ name: "ai-studio-service", level: env.LOG_LEVEL });

export interface StreamHandlers {
  onSession?: (data: any) => void;
  onChunk?: (data: any) => void;
  onArtifact?: (data: any) => void;
  onStatus?: (data: any) => void;
  onDone?: (data: any) => void;
  onError?: (err: any) => void;
}

export class AiStudioService {
  async createMessage(data: {
    conversationId: number;
    role: "user" | "assistant" | "system";
    content: string;
    artifactId?: number;
    artifactVersion?: number;
    tokenUsage?: any;
  }) {
    const message = await prisma.aiStudioMessage.create({
      data: {
        conversationId: data.conversationId,
        role: data.role,
        content: data.content || "",
        artifactId: data.artifactId,
        artifactVersion: data.artifactVersion,
        tokenUsage: data.tokenUsage || undefined,
      },
    });
    await prisma.aiStudioConversation.update({
      where: { id: data.conversationId },
      data: { lastMessageAt: new Date(), updatedAt: new Date() },
    });
    return message;
  }

  // ─── Conversations ──────────────────────────────────────────
  /**
   * Resolve the conversation used by a streaming turn. The UI may send a
   * stale/non-existent id (or no id at all), so never pass that value directly
   * into a relation-backed create operation.
   */
  async ensureConversation(id?: number, moduleContext = "all", tenantId?: string) {
    if (Number.isInteger(id) && (id as number) > 0) {
      const existing = await prisma.aiStudioConversation.findUnique({
        where: { id: id as number },
        select: { id: true, metadata: true },
      });
      if (existing) {
        const metaTenant = (existing.metadata as any)?.tenantId;
        if (!tenantId || metaTenant === tenantId) {
          return existing.id;
        }
      }
    }

    const conversation = await prisma.aiStudioConversation.create({
      data: {
        title: "New Studio Session",
        moduleContext,
        metadata: tenantId ? { tenantId } : {},
        createdBy: 1,
      },
      select: { id: true },
    });
    return conversation.id;
  }

  async getConversations(tenantId?: string) {
    const where: any = { deletedAt: null };
    if (tenantId) {
      where.metadata = { path: ["tenantId"], equals: tenantId };
    }
    return prisma.aiStudioConversation.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      include: {
        artifacts: {
          select: { id: true, title: true, type: true, status: true, currentVersion: true },
        },
      },
    });
  }

  async createConversation(data: {
    title?: string;
    projectId?: number;
    moduleContext?: string;
    metadata?: any;
    createdBy?: number;
    tenantId?: string;
  }) {
    const metadata = {
      ...(data.metadata || {}),
      ...(data.tenantId ? { tenantId: data.tenantId } : {}),
    };
    return prisma.aiStudioConversation.create({
      data: {
        title: data.title || "New Studio Session",
        projectId: data.projectId,
        moduleContext: data.moduleContext || "all",
        metadata,
        createdBy: data.createdBy || 1,
      },
    });
  }

  async getConversationDetail(id: number, tenantId?: string) {
    const conv = await prisma.aiStudioConversation.findUnique({
      where: { id },
      include: {
        artifacts: true,
        messages: {
          orderBy: { createdAt: "asc" },
        },
      },
    });
    if (!conv) return null;
    if (tenantId && (conv.metadata as any)?.tenantId !== tenantId) {
      return null;
    }
    return conv;
  }

  async updateConversation(
    id: number,
    data: { title?: string; isPinned?: boolean; activeArtifactId?: number; metadata?: any },
    tenantId?: string
  ) {
    if (tenantId) {
      const existing = await prisma.aiStudioConversation.findUnique({ where: { id }, select: { metadata: true } });
      if (!existing || (existing.metadata as any)?.tenantId !== tenantId) {
        throw new Error("Conversation not found for this tenant");
      }
      if (data.metadata) {
        data.metadata = { ...data.metadata, tenantId };
      }
    }
    return prisma.aiStudioConversation.update({
      where: { id },
      data: {
        ...data,
        updatedAt: new Date(),
      },
    });
  }

  async deleteConversation(id: number, tenantId?: string) {
    if (tenantId) {
      const existing = await prisma.aiStudioConversation.findUnique({ where: { id }, select: { metadata: true } });
      if (!existing || (existing.metadata as any)?.tenantId !== tenantId) {
        throw new Error("Conversation not found for this tenant");
      }
    }
    return prisma.aiStudioConversation.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  // ─── Artifacts ──────────────────────────────────────────────
  async getArtifacts(filter: { conversationId?: number; projectId?: number; type?: string; status?: string; tenantId?: string } = {}) {
    const where: any = { deletedAt: null };
    if (filter.conversationId) where.conversationId = Number(filter.conversationId);
    if (filter.projectId) where.projectId = Number(filter.projectId);
    if (filter.type) where.type = filter.type as any;
    if (filter.status) where.status = filter.status as any;
    if (filter.tenantId) {
      where.conversation = {
        metadata: { path: ["tenantId"], equals: filter.tenantId },
      };
    }

    return prisma.aiStudioArtifact.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      include: {
        versions: {
          orderBy: { version: "desc" },
          take: 5,
        },
      },
    });
  }

  async getArtifactById(id: number) {
    return prisma.aiStudioArtifact.findUnique({
      where: { id },
      include: {
        versions: {
          orderBy: { version: "desc" },
        },
      },
    });
  }

  async createArtifact(data: {
    conversationId?: number;
    projectId?: number;
    title: string;
    description?: string;
    type?: any;
    status?: any;
    prompt?: string;
    schemaPayload?: any;
    codePayload?: string;
    codePayloadBase64?: string;
    moduleTags?: any;
    createdBy?: number;
  }) {
    let code = data.codePayload;
    if (!code && data.codePayloadBase64) {
      try {
        code = Buffer.from(data.codePayloadBase64, "base64").toString("utf-8");
      } catch (_e) {
        code = data.codePayloadBase64;
      }
    }

    const artifact = await prisma.aiStudioArtifact.create({
      data: {
        conversationId: data.conversationId,
        projectId: data.projectId,
        title: data.title || "Untitled Artifact",
        description: data.description || "",
        type: data.type || "dashboard",
        status: data.status || "draft",
        currentVersion: 1,
        prompt: data.prompt || "",
        schemaPayload: data.schemaPayload || {},
        codePayload: code || "",
        moduleTags: data.moduleTags || [],
        createdBy: data.createdBy || 1,
      },
    });

    // Create initial version 1
    await prisma.aiStudioArtifactVersion.create({
      data: {
        artifactId: artifact.id,
        version: 1,
        prompt: data.prompt || "Initial creation",
        changeSummary: "Initial version created",
        schemaPayload: data.schemaPayload || {},
        codePayload: code || "",
        createdBy: data.createdBy || 1,
      },
    });

    return artifact;
  }

  async updateArtifact(id: number, data: {
    title?: string;
    description?: string;
    type?: any;
    status?: any;
    prompt?: string;
    schemaPayload?: any;
    codePayload?: string;
    codePayloadBase64?: string;
    moduleTags?: any;
    updatedBy?: number;
  }) {
    const existing = await prisma.aiStudioArtifact.findUnique({ where: { id } });
    if (!existing) throw new Error("Artifact not found");

    let code = data.codePayload;
    if (!code && data.codePayloadBase64) {
      try {
        code = Buffer.from(data.codePayloadBase64, "base64").toString("utf-8");
      } catch (_e) {
        code = data.codePayloadBase64;
      }
    }

    const nextVersion = existing.currentVersion + 1;

    const updated = await prisma.aiStudioArtifact.update({
      where: { id },
      data: {
        title: data.title ?? existing.title,
        description: data.description ?? existing.description,
        type: data.type ?? existing.type,
        status: data.status ?? existing.status,
        currentVersion: nextVersion,
        prompt: data.prompt ?? existing.prompt,
        schemaPayload: data.schemaPayload ?? existing.schemaPayload,
        codePayload: code ?? existing.codePayload,
        moduleTags: data.moduleTags ?? existing.moduleTags,
        updatedBy: data.updatedBy || 1,
      },
    });

    // Log new version
    await prisma.aiStudioArtifactVersion.create({
      data: {
        artifactId: id,
        version: nextVersion,
        prompt: data.prompt || "Updated via AI Studio",
        changeSummary: `Updated version ${nextVersion}`,
        schemaPayload: updated.schemaPayload || {},
        codePayload: updated.codePayload || "",
        createdBy: data.updatedBy || 1,
      },
    });

    return updated;
  }

  async restoreArtifactVersion(id: number, version: number) {
    const historical = await prisma.aiStudioArtifactVersion.findFirst({
      where: { artifactId: id, version },
    });
    if (!historical) throw new Error(`Version ${version} not found for artifact ${id}`);

    const existing = await prisma.aiStudioArtifact.findUnique({ where: { id } });
    const nextVersion = (existing?.currentVersion || 1) + 1;

    const updated = await prisma.aiStudioArtifact.update({
      where: { id },
      data: {
        currentVersion: nextVersion,
        schemaPayload: (historical.schemaPayload ?? {}) as any,
        codePayload: historical.codePayload,
        prompt: historical.prompt,
      },
    });

    await prisma.aiStudioArtifactVersion.create({
      data: {
        artifactId: id,
        version: nextVersion,
        prompt: `Restored from version ${version}`,
        changeSummary: `Restored state of version ${version}`,
        schemaPayload: (historical.schemaPayload ?? {}) as any,
        codePayload: historical.codePayload || "",
      },
    });

    return updated;
  }

  async publishArtifact(id: number, publishedConfig: any = {}) {
    return prisma.aiStudioArtifact.update({
      where: { id },
      data: {
        status: "published",
        publishedConfig: publishedConfig || {},
      },
    });
  }

  async deleteArtifact(id: number) {
    return prisma.aiStudioArtifact.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  // ─── Usage, Metrics & Audit ──────────────────────────────────
  async getUsageMetrics() {
    const totalConversations = await prisma.aiStudioConversation.count({ where: { deletedAt: null } });
    const totalArtifacts = await prisma.aiStudioArtifact.count({ where: { deletedAt: null } });
    const publishedArtifacts = await prisma.aiStudioArtifact.count({ where: { status: "published", deletedAt: null } });

    const auditAggregate = await prisma.aiStudioAuditLog.aggregate({
      _sum: {
        promptTokens: true,
        completionTokens: true,
        totalTokens: true,
      },
      _count: {
        id: true,
      },
    });

    return {
      totalConversations,
      totalArtifacts,
      publishedArtifacts,
      totalRequests: auditAggregate._count.id || 0,
      tokens: {
        prompt: auditAggregate._sum.promptTokens || 0,
        completion: auditAggregate._sum.completionTokens || 0,
        total: auditAggregate._sum.totalTokens || 0,
      },
      quotaLimit: 5000000,
      quotaUsed: auditAggregate._sum.totalTokens || 0,
    };
  }

  async logAudit(data: {
    userId?: number;
    conversationId?: number;
    artifactId?: number;
    actionType: string;
    module?: string;
    status?: string;
    model?: string;
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
    latencyMs?: number;
    details?: any;
  }) {
    try {
      return await prisma.aiStudioAuditLog.create({
        data: {
          userId: data.userId || 1,
          conversationId: data.conversationId,
          artifactId: data.artifactId,
          actionType: data.actionType,
          module: data.module || "all",
          status: data.status || "success",
          model: data.model || env.OPENAI_MODEL || "gpt-4o",
          promptTokens: data.promptTokens || 0,
          completionTokens: data.completionTokens || 0,
          totalTokens: data.totalTokens || 0,
          latencyMs: data.latencyMs || 0,
          details: data.details || {},
        },
      });
    } catch (e) {
      logger.error({ err: e }, "Failed to log ai studio audit");
    }
  }
}

export const aiStudioService = new AiStudioService();
