import pino from "pino";
import { env } from "../config/env.js";
import { votelSyncService } from "../services/votel-sync.service.js";

const logger = pino({ name: "votel-sync-worker", level: env.LOG_LEVEL });

let isRunning = false;
let timer: NodeJS.Timeout | null = null;

async function runCycle() {
  if (isRunning) {
    logger.debug("Sync cycle already in progress, skipping tick");
    return;
  }

  isRunning = true;
  try {
    logger.info("Starting Votel sync poll cycle");
    await votelSyncService.syncAllActiveInstallations();
    logger.info("Completed Votel sync poll cycle");
  } catch (error) {
    logger.error({ error }, "Unhandled error during Votel sync cycle");
  } finally {
    isRunning = false;
  }
}

export function startWorker() {
  const interval = env.VOTEL_POLL_INTERVAL_MS;
  logger.info({ intervalMs: interval }, "Starting Votel sync worker");

  // Run initial sync cycle immediately
  runCycle();

  timer = setInterval(runCycle, interval);
}

export function stopWorker() {
  if (timer) {
    clearInterval(timer);
    timer = null;
    logger.info("Votel sync worker stopped");
  }
}

// Auto-start when executed as the main entry point
const isMainScript =
  !process.send ||
  require.main === module ||
  (process.argv[1] && process.argv[1].includes("votel-sync.worker"));

if (isMainScript || !module.parent) {
  startWorker();

  process.on("SIGINT", () => {
    stopWorker();
    process.exit(0);
  });
  process.on("SIGTERM", () => {
    stopWorker();
    process.exit(0);
  });
}

