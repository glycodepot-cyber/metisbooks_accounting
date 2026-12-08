import { prisma } from "../lib/prisma.js";

export const AI_STUDIO_ARTIFACT_TYPES = [
  "dashboard",
  "report",
  "form",
  "workflow",
  "chart",
  "table",
  "image",
  "custom_app",
];

export const AI_STUDIO_ARTIFACT_STATUSES = ["draft", "published", "archived"];

export const AI_STUDIO_MODULES = [
  "all",
  "projects",
  "boq",
  "finance",
  "hrms",
  "procurement",
  "approvals",
];

export const AiStudioConversation = prisma.aiStudioConversation;
export const AiStudioArtifact = prisma.aiStudioArtifact;
export const AiStudioArtifactVersion = prisma.aiStudioArtifactVersion;
export const AiStudioMessage = prisma.aiStudioMessage;
export const AiStudioAuditLog = prisma.aiStudioAuditLog;

export default {
  AiStudioConversation,
  AiStudioArtifact,
  AiStudioArtifactVersion,
  AiStudioMessage,
  AiStudioAuditLog,
  AI_STUDIO_ARTIFACT_TYPES,
  AI_STUDIO_ARTIFACT_STATUSES,
  AI_STUDIO_MODULES,
};
