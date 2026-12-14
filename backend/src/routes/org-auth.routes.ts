import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.middleware.js";
import { oauthRateLimit } from "../middleware/rate-limit.middleware.js";
import { orgAuthService } from "../services/org-auth.service.js";

const registerSchema = z.object({
  organizationName: z.string().min(1, "Organization name is required").max(200),
  fullName: z.string().min(1, "Full name is required").max(200),
  email: z.string().email("Valid email is required"),
  password: z.string().min(6, "Password must be at least 6 characters").max(128),
  phone: z.string().optional(),
  niche: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().email("Valid email is required"),
  password: z.string().min(1, "Password is required"),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1, "Refresh token is required"),
});

const forgotPasswordSchema = z.object({
  email: z.string().email("Valid email is required"),
});

const resetPasswordSchema = z.object({
  token: z.string().min(1, "Reset token is required"),
  newPassword: z.string().min(6, "Password must be at least 6 characters").max(128),
});

const updateOrgSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  legalName: z.string().max(200).optional(),
  email: z.string().max(200).optional(),
  phone: z.string().max(60).optional(),
  website: z.string().max(255).optional(),
  niche: z.string().max(120).optional(),
  currency: z.string().max(16).optional(),
  streetAddress: z.string().max(300).optional(),
  city: z.string().max(120).optional(),
  stateProv: z.string().max(120).optional(),
  postalCode: z.string().max(40).optional(),
  country: z.string().max(120).optional(),
  timeZone: z.string().max(120).optional(),
  logoUrl: z.string().nullable().optional(),
});

const updateProfileSchema = z.object({
  fullName: z.string().min(1).max(200).optional(),
  phone: z.string().max(60).optional(),
});

export const orgAuthRouter = Router();

orgAuthRouter.post("/register", async (req, res, next) => {
  try {
    const input = registerSchema.parse(req.body);
    const result = await orgAuthService.register(input);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

orgAuthRouter.post("/login", async (req, res, next) => {
  try {
    const input = loginSchema.parse(req.body);
    const result = await orgAuthService.login(input);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

orgAuthRouter.post("/refresh", async (req, res, next) => {
  try {
    const input = refreshSchema.parse(req.body);
    const result = await orgAuthService.refresh(input.refreshToken);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

orgAuthRouter.post("/forgot-password", oauthRateLimit, async (req, res, next) => {
  try {
    const input = forgotPasswordSchema.parse(req.body);
    const originHeader = typeof req.headers.origin === "string" ? req.headers.origin : undefined;
    const result = await orgAuthService.forgotPassword(input.email, originHeader);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

orgAuthRouter.post("/reset-password", oauthRateLimit, async (req, res, next) => {
  try {
    const input = resetPasswordSchema.parse(req.body);
    const result = await orgAuthService.resetPassword(input.token, input.newPassword);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

orgAuthRouter.get("/me", requireAuth, async (req, res, next) => {
  try {
    const result = await orgAuthService.getMe(req.auth!);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

orgAuthRouter.put("/profile", requireAuth, async (req, res, next) => {
  try {
    const input = updateProfileSchema.parse(req.body);
    const result = await orgAuthService.updateUserProfile(req.auth!, input);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

export const organizationRouter = Router();

organizationRouter.get("/", requireAuth, async (req, res, next) => {
  try {
    const result = await orgAuthService.getMe(req.auth!);
    res.status(200).json(result.organization);
  } catch (err) {
    next(err);
  }
});

organizationRouter.put("/", requireAuth, async (req, res, next) => {
  try {
    const input = updateOrgSchema.parse(req.body);
    const result = await orgAuthService.updateOrganization(req.auth!, input);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});
