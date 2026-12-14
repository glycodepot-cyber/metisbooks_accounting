import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../middleware/error.middleware.js";
import { mailerService } from "./mailer.service.js";
import { saveLocally } from "../utils/savelocally.js";

async function persistLogoIfDataUrl(logoUrl: string | null | undefined): Promise<string | null | undefined> {
  if (!logoUrl) return logoUrl;
  const match = logoUrl.match(/^data:image\/([a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return logoUrl;
  const rawExt = match[1].toLowerCase().replace("jpeg", "jpg").replace("svg+xml", "svg");
  const buffer = Buffer.from(match[2], "base64");
  const savedPath = await saveLocally({ originalname: `org-logo.${rawExt}`, buffer });
  return `${env.APP_BASE_URL.replace(/\/+$/, "")}${savedPath}`;
}
import {
  ACCESS_TOKEN_TTL_SECONDS,
  issueAccessToken,
  issueRefreshToken,
  verifyRefreshToken,
} from "../security/session-token.js";

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(":");
  if (!salt || !keyHex) return false;
  const derived = scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== keyBuf.length) return false;
  return timingSafeEqual(derived, keyBuf);
}

function makeOrgSlug(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "org";
  const suffix = randomBytes(3).toString("hex");
  return `${base}-${suffix}`;
}

export interface RegisterOrgUserInput {
  organizationName: string;
  fullName: string;
  email: string;
  password: string;
  phone?: string;
  niche?: string;
}

export interface LoginOrgUserInput {
  email: string;
  password: string;
}

export interface UpdateOrganizationInput {
  name?: string;
  legalName?: string;
  email?: string;
  phone?: string;
  website?: string;
  niche?: string;
  currency?: string;
  streetAddress?: string;
  city?: string;
  stateProv?: string;
  postalCode?: string;
  country?: string;
  timeZone?: string;
  logoUrl?: string | null;
}

function sanitizeUser(user: {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: string;
  organizationId: string;
  createdAt: Date;
}) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    role: user.role,
    organizationId: user.organizationId,
    createdAt: user.createdAt,
  };
}

export const orgAuthService = {
  /**
   * Register a new Organization with its single owner User (1:1).
   * Returns an organization-scoped session token where tenantId = organization.id.
   */
  async register(input: RegisterOrgUserInput) {
    const email = input.email.trim().toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new AppError(409, "An account with this email already exists.", "EMAIL_EXISTS");
    }

    const passwordHash = hashPassword(input.password);
    const slug = makeOrgSlug(input.organizationName);

    const organization = await prisma.organization.create({
      data: {
        name: input.organizationName.trim(),
        slug,
        email,
        phone: input.phone?.trim() || null,
        niche: input.niche?.trim() || null,
        user: {
          create: {
            email,
            passwordHash,
            fullName: input.fullName.trim(),
            phone: input.phone?.trim() || null,
            role: "owner",
          },
        },
      },
      include: { user: true },
    });

    if (!organization.user) {
      throw new AppError(500, "Failed to create organization owner user.", "USER_CREATE_FAILED");
    }

    const accessToken = issueAccessToken(organization.id, {
      userId: organization.user.id,
      organizationId: organization.id,
    });
    const refreshToken = issueRefreshToken(organization.id, {
      userId: organization.user.id,
      organizationId: organization.id,
    });

    // Fire-and-forget welcome email via Votel internal mailer
    mailerService
      .sendWelcomeEmail({
        to: organization.user.email,
        fullName: organization.user.fullName,
        organizationName: organization.name,
        tenantId: organization.id,
      })
      .catch(() => {});

    return {
      accessToken,
      refreshToken,
      token: accessToken,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      tenantId: organization.id,
      user: sanitizeUser(organization.user),
      organization: {
        ...organization,
        user: undefined,
      },
    };
  },

  /**
   * Authenticate an existing User and return their Organization-scoped session token.
   */
  async login(input: LoginOrgUserInput) {
    const email = input.email.trim().toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email },
      include: { organization: true },
    });

    if (!user || !verifyPassword(input.password, user.passwordHash)) {
      throw new AppError(401, "Invalid email or password.", "INVALID_CREDENTIALS");
    }

    const accessToken = issueAccessToken(user.organizationId, {
      userId: user.id,
      organizationId: user.organizationId,
    });
    const refreshToken = issueRefreshToken(user.organizationId, {
      userId: user.id,
      organizationId: user.organizationId,
    });

    return {
      accessToken,
      refreshToken,
      token: accessToken,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      tenantId: user.organizationId,
      user: sanitizeUser(user),
      organization: user.organization,
    };
  },

  /**
   * Exchange a valid refresh token for a fresh accessToken + rotated refreshToken.
   */
  async refresh(refreshTokenInput: string) {
    let decoded: { tenantId: string; userId?: string; organizationId?: string };
    try {
      decoded = verifyRefreshToken(refreshTokenInput);
    } catch {
      throw new AppError(401, "Invalid or expired refresh token.", "INVALID_REFRESH_TOKEN");
    }

    const orgId = decoded.organizationId || decoded.tenantId;
    const organization = await prisma.organization.findUnique({
      where: { id: orgId },
      include: { user: true },
    });

    if (!organization || !organization.user) {
      throw new AppError(401, "Account no longer exists.", "ACCOUNT_NOT_FOUND");
    }

    const accessToken = issueAccessToken(organization.id, {
      userId: organization.user.id,
      organizationId: organization.id,
    });
    const refreshToken = issueRefreshToken(organization.id, {
      userId: organization.user.id,
      organizationId: organization.id,
    });

    // Fire-and-forget welcome email via Votel internal mailer
    mailerService
      .sendWelcomeEmail({
        to: organization.user.email,
        fullName: organization.user.fullName,
        organizationName: organization.name,
        tenantId: organization.id,
      })
      .catch(() => {});

    return {
      accessToken,
      refreshToken,
      token: accessToken,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      tenantId: organization.id,
      user: sanitizeUser(organization.user),
      organization: {
        ...organization,
        user: undefined,
      },
    };
  },

  /**
   * Get the current authenticated User and their Organization.
   */
  async getMe(auth: { tenantId: string; userId?: string; organizationId?: string }) {
    const orgId = auth.organizationId || auth.tenantId;
    const organization = await prisma.organization.findUnique({
      where: { id: orgId },
      include: { user: true },
    });

    if (!organization) {
      return { user: null, organization: null };
    }

    return {
      user: organization.user ? sanitizeUser(organization.user) : null,
      organization: {
        ...organization,
        user: undefined,
      },
    };
  },

  /**
   * Update the current Organization's brand/business details.
   */
  async updateOrganization(
    auth: { tenantId: string; organizationId?: string },
    input: UpdateOrganizationInput
  ) {
    const orgId = auth.organizationId || auth.tenantId;
    const existing = await prisma.organization.findUnique({ where: { id: orgId } });
    if (!existing) {
      throw new AppError(404, "Organization not found.", "ORG_NOT_FOUND");
    }

    const resolvedLogoUrl =
      input.logoUrl !== undefined ? await persistLogoIfDataUrl(input.logoUrl) : undefined;

    const updated = await prisma.organization.update({
      where: { id: orgId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.legalName !== undefined ? { legalName: input.legalName } : {}),
        ...(input.email !== undefined ? { email: input.email } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.website !== undefined ? { website: input.website } : {}),
        ...(input.niche !== undefined ? { niche: input.niche } : {}),
        ...(input.currency !== undefined ? { currency: input.currency } : {}),
        ...(input.streetAddress !== undefined ? { streetAddress: input.streetAddress } : {}),
        ...(input.city !== undefined ? { city: input.city } : {}),
        ...(input.stateProv !== undefined ? { stateProv: input.stateProv } : {}),
        ...(input.postalCode !== undefined ? { postalCode: input.postalCode } : {}),
        ...(input.country !== undefined ? { country: input.country } : {}),
        ...(input.timeZone !== undefined ? { timeZone: input.timeZone } : {}),
        ...(resolvedLogoUrl !== undefined ? { logoUrl: resolvedLogoUrl } : {}),
      },
    });

    return updated;
  },

  /**
   * Update the single User's profile for the current Organization.
   */
  async updateUserProfile(
    auth: { tenantId: string; userId?: string; organizationId?: string },
    input: { fullName?: string; phone?: string }
  ) {
    const orgId = auth.organizationId || auth.tenantId;
    const user = auth.userId
      ? await prisma.user.findUnique({ where: { id: auth.userId } })
      : await prisma.user.findUnique({ where: { organizationId: orgId } });

    if (!user) {
      throw new AppError(404, "User not found.", "USER_NOT_FOUND");
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
      },
    });

    return sanitizeUser(updated);
  },

  /**
   * Generate a 30-minute signed password reset token and email it via Votel.
   * Always returns a generic success message to prevent email enumeration.
   */
  async forgotPassword(emailInput: string, requestOrigin?: string) {
    const email = emailInput.trim().toLowerCase();
    const user = await prisma.user.findUnique({ where: { email } });

    if (user) {
      const exp = Math.floor(Date.now() / 1000) + 60 * 30; // 30 minutes
      const pwdFp = user.passwordHash.slice(0, 16); // invalidates token once password changes
      const payloadB64 = Buffer.from(
        JSON.stringify({ purpose: "password_reset", uid: user.id, email: user.email, pwdFp, exp })
      ).toString("base64url");
      const sig = createHmac("sha256", env.SESSION_SECRET).update(payloadB64).digest("base64url");
      const token = `${payloadB64}.${sig}`;
      const baseUrl = (requestOrigin || env.DASHBOARD_BASE_URL).replace(/\/+$/, "");
      const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(token)}`;

      await mailerService.sendMail({
        to: user.email,
        tenantId: user.organizationId,
        subject: "Reset your MetisSuite password",
        body: [
          `Hi ${user.fullName},`,
          "",
          "We received a request to reset your MetisSuite ERP password.",
          `Click the link below to set a new password (valid for 30 minutes):`,
          "",
          resetUrl,
          "",
          "If you didn't request this, you can safely ignore this email.",
          "",
          "Best regards,",
          "MetisSuite Support",
        ].join("\n"),
      });
    }

    return {
      sent: true,
      message: "If an account with that email exists, a password reset link has been sent.",
    };
  },

  /**
   * Verify a signed password reset token and update the user's password.
   */
  async resetPassword(token: string, newPassword: string) {
    const dot = token.lastIndexOf(".");
    if (dot === -1) {
      throw new AppError(400, "Invalid or expired reset token.", "INVALID_RESET_TOKEN");
    }

    const payloadB64 = token.slice(0, dot);
    const sig = token.slice(dot + 1);
    const expectedSig = createHmac("sha256", env.SESSION_SECRET)
      .update(payloadB64)
      .digest("base64url");

    if (
      sig.length !== expectedSig.length ||
      !timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))
    ) {
      throw new AppError(400, "Invalid or expired reset token.", "INVALID_RESET_TOKEN");
    }

    let payload: { purpose?: string; uid?: string; pwdFp?: string; exp?: number };
    try {
      payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
    } catch {
      throw new AppError(400, "Invalid reset token payload.", "INVALID_RESET_TOKEN");
    }

    if (
      payload.purpose !== "password_reset" ||
      !payload.uid ||
      !payload.exp ||
      payload.exp < Math.floor(Date.now() / 1000)
    ) {
      throw new AppError(400, "Reset token has expired. Please request a new one.", "RESET_TOKEN_EXPIRED");
    }

    const user = await prisma.user.findUnique({ where: { id: payload.uid } });
    if (!user || user.passwordHash.slice(0, 16) !== payload.pwdFp) {
      throw new AppError(
        400,
        "This reset link has already been used or is no longer valid.",
        "RESET_TOKEN_USED"
      );
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: hashPassword(newPassword) },
    });

    mailerService
      .sendSecurityAlert({
        to: user.email,
        fullName: user.fullName,
        title: "Your password was changed",
        details: "Your MetisSuite ERP password was successfully reset.",
        tenantId: user.organizationId,
      })
      .catch(() => {});

    return {
      reset: true,
      message: "Password has been reset successfully. You can now sign in.",
    };
  },
};
