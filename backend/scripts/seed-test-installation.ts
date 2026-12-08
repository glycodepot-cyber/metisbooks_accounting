import { PrismaClient } from "@prisma/client";
import { encryptToken } from "../src/security/token-encryption.js";
import dotenv from "dotenv";

dotenv.config();

const prisma = new PrismaClient();

async function main() {
  const locationId = "8456urOgJzHTKGF6mxJ9"; // TIGRID TECHNOLOGIES sub-account

  // Placeholder — replace with real token once OAuth is unblocked
  const placeholderToken = "REPLACE_WITH_REAL_TOKEN";

  const installation = await prisma.installation.upsert({
    where: { locationId },
    create: {
      locationId,
      companyId: "test-company",
      status: "active",
      grantedScopes: ["contacts.readonly", "contacts.write", "calendars.readonly"],
      accessTokenEncrypted: encryptToken(placeholderToken),
      refreshTokenEncrypted: encryptToken("REPLACE_WITH_REAL_REFRESH_TOKEN"),
      accessTokenExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      tokenVersion: 1,
      installedAt: new Date(),
    },
    update: {
      status: "active",
      updatedAt: new Date(),
    },
  });

  console.log("✅ Test installation seeded:");
  console.log("  ID:", installation.id);
  console.log("  Location:", installation.locationId);
  console.log("  Status:", installation.status);
  console.log("\nReplace placeholder tokens with real ones once OAuth is unblocked.");
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
