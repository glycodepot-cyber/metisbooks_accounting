import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../middleware/error.middleware.js";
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
};
