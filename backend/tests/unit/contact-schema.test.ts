import { describe, it, expect } from "vitest";
import { contactCreateSchema } from "../../src/schemas/contact.schema.js";

describe("contactCreateSchema", () => {
  it("accepts a payload with email only", () => {
    const result = contactCreateSchema.safeParse({ email: "jane@example.com" });
    expect(result.success).toBe(true);
  });

  it("accepts a payload with phone only", () => {
    const result = contactCreateSchema.safeParse({ phone: "+1-555-000-0000" });
    expect(result.success).toBe(true);
  });

  it("accepts a payload with both email and phone", () => {
    const result = contactCreateSchema.safeParse({
      email: "jane@example.com",
      phone: "+1-555-000-0000",
    });
    expect(result.success).toBe(true);
  });

  it("rejects when neither email nor phone is provided", () => {
    const result = contactCreateSchema.safeParse({ firstName: "Jane" });
    expect(result.success).toBe(false);
    const msg = JSON.stringify(result.error?.issues);
    expect(msg).toMatch(/email or phone/i);
  });

  it("rejects an invalid email format", () => {
    const result = contactCreateSchema.safeParse({ email: "not-an-email" });
    expect(result.success).toBe(false);
  });

  it("does not include locationId in the schema (it comes from auth context)", () => {
    // locationId in body should be stripped (not validated) since schema no longer declares it
    const result = contactCreateSchema.safeParse({
      email: "jane@example.com",
      locationId: "some-location",
    });
    expect(result.success).toBe(true);
    // Zod strips unknown keys by default — locationId should not appear in output
    expect((result.data as Record<string, unknown>)["locationId"]).toBeUndefined();
  });

  it("accepts all optional fields together", () => {
    const result = contactCreateSchema.safeParse({
      firstName: "Jane",
      lastName: "Doe",
      email: "jane@example.com",
      phone: "+1-555-000-0000",
      source: "Website",
      tags: ["dental", "new-patient"],
      companyName: "Doe Dental",
      address1: "123 Main St",
      city: "Springfield",
      state: "IL",
      postalCode: "62701",
      country: "US",
      dnd: false,
    });
    expect(result.success).toBe(true);
  });
});
