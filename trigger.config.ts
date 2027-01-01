import { defineConfig } from "@trigger.dev/sdk";

export default defineConfig({
  project: "proj_zzeotlvzgrsphusqelwt",
  runtime: "node",
  logLevel: "log",
  // The max compute seconds a task is allowed to run.
  maxDuration: 3600,
  retries: {
    enabledInDev: true,
    default: {
      maxAttempts: 3,
      minTimeoutInMs: 1000,
      maxTimeoutInMs: 10000,
      factor: 2,
      randomize: true,
    },
  },
  dirs: ["./src/trigger"],
});
