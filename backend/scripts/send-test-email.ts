import { mailerService } from "../src/services/mailer.service.js";

const to = process.argv[2] || "nikhil117tg@gmail.com";
const from = process.argv[3] || "support@metissuiteai.app";

async function main() {
  console.log(`Sending test email via Votel from ${from} to ${to}...`);
  const result = await mailerService.sendMail({
    to,
    from,
    subject: "MetisSuite ERP — Votel Email Provider Test",
    body: [
      "Hello,",
      "",
      "This is a test email sent from MetisSuite ERP using Votel as the internal email provider.",
      `Timestamp: ${new Date().toISOString()}`,
      "",
      "Best regards,",
      "MetisSuite ERP",
    ].join("\n"),
  });

  console.log("Result:", JSON.stringify(result, null, 2));
  if (!result.sent) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Unexpected error:", err);
  process.exit(1);
});
