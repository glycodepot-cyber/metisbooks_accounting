import { z } from "zod";

export const contactCreateSchema = z.object({
  firstName: z.string().min(1).optional(),
  lastName: z.string().optional(),
  name: z.string().optional(),
  email: z.string().email().optional(),
  phone: z.string().optional(),
  source: z.string().optional(),
  tags: z.array(z.string()).optional(),
  companyName: z.string().optional(),
  address1: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  postalCode: z.string().optional(),
  country: z.string().optional(),
  dnd: z.boolean().optional(),
}).refine((d) => d.email || d.phone, {
  message: "At least one of email or phone is required",
});

export type ContactCreateInput = z.infer<typeof contactCreateSchema>;
