
import "dotenv/config";
import prisma from "../config/prisma.js";

const STALE_THRESHOLD_MINUTES = 60;

const isApplyMode = process.argv.includes("--apply");

const recoverStaleDocuments = async () => {
  const cutoffTime = new Date(
    Date.now() - STALE_THRESHOLD_MINUTES * 60 * 1000
  );

  console.log("\nKnowledge Base Stale Processing Recovery");
  console.log("-----------------------------------------");
  console.log(`Mode: ${isApplyMode ? "APPLY" : "DRY RUN"}`);
  console.log(`Threshold: ${STALE_THRESHOLD_MINUTES} minutes`);
  console.log(`Cutoff: ${cutoffTime.toISOString()}\n`);

  // Include older records created before processingStartedAt was introduced.
  const staleCondition = {
    status: "PROCESSING",
    OR: [
      {
        processingStartedAt: {
          lt: cutoffTime,
        },
      },
      {
        processingStartedAt: null,
        updatedAt: {
          lt: cutoffTime,
        },
      },
    ],
  };

  const staleDocuments =
    await prisma.knowledgeBaseDocument.findMany({
      where: staleCondition,
      select: {
        id: true,
        organizationId: true,
        originalFilename: true,
        status: true,
        processingStartedAt: true,
        updatedAt: true,
      },
    });

  console.log(`Stale documents found: ${staleDocuments.length}\n`);

  if (staleDocuments.length === 0) {
    console.log("No stale documents require recovery.");
    return;
  }

  staleDocuments.forEach((document, index) => {
    console.log(`${index + 1}. ${document.originalFilename}`);
    console.log(`   Document ID: ${document.id}`);
    console.log(
      `   Processing started: ${
        document.processingStartedAt?.toISOString() ?? "Unknown"
      }`
    );
    console.log(`   Last updated: ${document.updatedAt.toISOString()}`);
    console.log("");
  });

  if (!isApplyMode) {
    console.log("DRY RUN: No database records were modified.");
    console.log("Run with --apply to recover these documents.");
    return;
  }

  // Atomically recover only documents that are still stale.
  const result = await prisma.knowledgeBaseDocument.updateMany({
    where: staleCondition,
    data: {
      status: "FAILED",
      processingError:
        "Processing interrupted. Document marked as failed by stale-processing recovery.",
      processingStartedAt: null,
    },
  });

  console.log("-----------------------------------------");
  console.log(`Documents recovered: ${result.count}`);
  console.log("Recovered documents can now be retried.");
};

try {
  await recoverStaleDocuments();
} catch (error) {
  console.error("Stale recovery failed:", error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
