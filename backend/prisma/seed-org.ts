import "dotenv/config";
import { randomBytes, scryptSync } from "node:crypto";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

async function main() {
  const email = "nikhil117tg@gmail.com";
  const defaultPassword = "Password@123";
  const orgSlug = "tigrid-technologies";

  const existingUser = await prisma.user.findUnique({
    where: { email },
    include: { organization: true },
  });

  if (existingUser) {
    console.log("User already exists:", {
      userId: existingUser.id,
      email: existingUser.email,
      organizationId: existingUser.organizationId,
      organizationName: existingUser.organization.name,
    });
    return;
  }

  const org = await prisma.organization.upsert({
    where: { slug: orgSlug },
    update: {},
    create: {
      name: "TIGRID Technologies",
      legalName: "TIGRID Technologies Private Limited",
      slug: orgSlug,
      email,
      phone: "7907304002",
      website: "https://tigrid.in",
      niche: "Software Company",
      currency: "USD",
      streetAddress: "1ST FLOOR, Technopark Trivandrum, M Squared Building",
      city: "Thiruvananthapuram",
      stateProv: "Kerala",
      postalCode: "695582",
      country: "India",
      timeZone: "GMT+05:30 Asia/Calcutta (IST)",
    },
  });

  const user = await prisma.user.create({
    data: {
      email,
      passwordHash: hashPassword(defaultPassword),
      fullName: "Nikhil Scaria",
      phone: "7907304002",
      role: "owner",
      organizationId: org.id,
    },
  });

  console.log("Seeded organization & owner user:", {
    organizationId: org.id,
    organizationName: org.name,
    userId: user.id,
    email: user.email,
    password: defaultPassword,
  });
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
