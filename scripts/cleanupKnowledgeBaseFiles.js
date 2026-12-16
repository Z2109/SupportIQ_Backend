
import "dotenv/config";

import fs from "node:fs/promises";
import path from "node:path";

import prisma from "../config/prisma.js";

const STORAGE_ROOT = path.resolve(
  process.cwd(),
  "uploads",
  "knowledge-base"
);

const GRACE_PERIOD_HOURS = 24;
const GRACE_PERIOD_MS = GRACE_PERIOD_HOURS * 60 * 60 * 1000;

const DELETE_MODE = process.argv.includes("--delete");

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const FILE_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(pdf|docx|txt)$/i;

const isValidStorageKey = (storageKey) => {
  if (typeof storageKey !== "string") {
    return false;
  }

  const parts = storageKey.split("/");

  return (
    parts.length === 2 &&
    UUID_REGEX.test(parts[0]) &&
    FILE_REGEX.test(parts[1])
  );
};

const resolveSafePath = (storageKey) => {
  if (!isValidStorageKey(storageKey)) {
    throw new Error("Invalid storage key.");
  }

  const fullPath = path.resolve(
    STORAGE_ROOT,
    ...storageKey.split("/")
  );

  const relativePath = path.relative(STORAGE_ROOT, fullPath);

  if (
    relativePath.startsWith("..") ||
    path.isAbsolute(relativePath)
  ) {
    throw new Error("Path is outside Knowledge Base storage.");
  }

  return fullPath;
};

const collectStorageFiles = async (directory, results = []) => {
  let entries;

  try {
    entries = await fs.readdir(directory, {
      withFileTypes: true,
    });
  } catch (error) {
    if (error.code === "ENOENT") {
      return results;
    }

    throw error;
  }

  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);

    if (entry.isSymbolicLink()) {
      continue;
    }

    if (entry.isDirectory()) {
      if (!UUID_REGEX.test(entry.name)) {
        continue;
      }

      await collectStorageFiles(fullPath, results);
      continue;
    }

    if (entry.isFile() && FILE_REGEX.test(entry.name)) {
      const relativePath = path.relative(STORAGE_ROOT, fullPath);

      const storageKey = relativePath
        .split(path.sep)
        .join("/");

      if (isValidStorageKey(storageKey)) {
        results.push({
          storageKey,
          fullPath,
        });
      }
    }
  }

  return results;
};

const isRegisteredInDatabase = async (storageKey) => {
  const document = await prisma.knowledgeBaseDocument.findFirst({
    where: {
      storageKey,
    },
    select: {
      id: true,
    },
  });

  return Boolean(document);
};

const cleanupKnowledgeBaseFiles = async () => {
  let deletedCount = 0;
  let failedCount = 0;

  try {
    console.log("\nKnowledge Base orphaned-file cleanup");
    console.log("-------------------------------------");

    console.log(`Mode: ${DELETE_MODE ? "DELETE" : "DRY RUN"}`);
    console.log(`Storage: ${STORAGE_ROOT}`);
    console.log(`Grace period: ${GRACE_PERIOD_HOURS} hours\n`);

    // 1. Fetch registered document storage keys.
    const documents = await prisma.knowledgeBaseDocument.findMany({
      select: {
        storageKey: true,
      },
    });

    const registeredFiles = new Set(
      documents.map((document) => document.storageKey)
    );

    // 2. Collect files from storage.
    const storageFiles = await collectStorageFiles(STORAGE_ROOT);

    // 3. Identify orphaned files.
    const orphanedFiles = [];

    for (const file of storageFiles) {
      if (registeredFiles.has(file.storageKey)) {
        continue;
      }

      try {
        const stats = await fs.lstat(file.fullPath);

        if (!stats.isFile() || stats.isSymbolicLink()) {
          continue;
        }

        const age = Date.now() - stats.mtimeMs;

        if (age < GRACE_PERIOD_MS) {
          continue;
        }

        orphanedFiles.push({
          ...file,
          size: stats.size,
        });
      } catch (error) {
        if (error.code === "ENOENT") {
          continue;
        }

        throw error;
      }
    }

    console.log(`Registered database documents: ${documents.length}`);
    console.log(`Files found in storage: ${storageFiles.length}`);
    console.log(`Orphaned files eligible for cleanup: ${orphanedFiles.length}\n`);

    if (orphanedFiles.length === 0) {
      console.log("No orphaned files eligible for cleanup.");
      return;
    }

    // 4. Display eligible files.
    for (const file of orphanedFiles) {
      console.log(`- ${file.storageKey}`);
      console.log(`  Size: ${(file.size / 1024).toFixed(2)} KB`);
    }

    // 5. Dry-run protection.
    if (!DELETE_MODE) {
      console.log("\nDRY RUN completed. No files were deleted.");
      console.log("Run with --delete to remove eligible orphaned files.");
      return;
    }

    // 6. Delete eligible files with a fresh database check.
    for (const file of orphanedFiles) {
      try {
        const registered = await isRegisteredInDatabase(
          file.storageKey
        );

        if (registered) {
          console.log(
            `Skipped: ${file.storageKey} (now registered in database)`
          );

          continue;
        }

        const safePath = resolveSafePath(file.storageKey);

        const stats = await fs.lstat(safePath);

        if (!stats.isFile() || stats.isSymbolicLink()) {
          console.log(`Skipped unsafe file: ${file.storageKey}`);
          continue;
        }

        const age = Date.now() - stats.mtimeMs;

        if (age < GRACE_PERIOD_MS) {
          console.log(`Skipped recent file: ${file.storageKey}`);
          continue;
        }

        await fs.unlink(safePath);

        deletedCount++;

        console.log(`Deleted: ${file.storageKey}`);
      } catch (error) {
        if (error.code === "ENOENT") {
          continue;
        }

        failedCount++;

        console.error(
          `Failed to delete ${file.storageKey}:`,
          error.message
        );
      }
    }

    console.log("\nCleanup completed.");
    console.log(`Deleted: ${deletedCount}`);
    console.log(`Failed: ${failedCount}`);
  } catch (error) {
    console.error("Knowledge Base cleanup failed:", error);

    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
};

cleanupKnowledgeBaseFiles();
