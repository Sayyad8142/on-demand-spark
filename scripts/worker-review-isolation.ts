import type { Plugin } from "vite";

const reviewModes = new Set(["bank-verification-review", "smart-payout-candidate", "development"]);

/** Remove review imports before Vite discovers dynamic chunks, not after bundling. */
function stripBlock(source: string, label: string, indent: string): string {
  const begin = `${indent}// WORKER_REVIEW_${label}_BEGIN`;
  const end = `${indent}// WORKER_REVIEW_${label}_END`;
  const start = source.indexOf(begin);
  const finish = source.indexOf(end);
  if (start < 0 || finish < start || source.indexOf(begin, start + begin.length) >= 0) {
    throw new Error("Worker review bootstrap boundary missing or ambiguous");
  }
  return source.slice(0, start) + source.slice(finish + end.length);
}

export const stripWorkerReviewBootstrap = (source: string) => stripBlock(source, "BOOTSTRAP", "  ");
export const stripWorkerReviewApp = (source: string) => stripBlock(stripBlock(source, "APP_IMPORT", ""), "APP_GATE", "  ");

export function workerReviewIsolation(mode: string): Plugin {
  const normalBuild = !reviewModes.has(mode);
  return {
    name: "worker-review-isolation",
    apply: "build",
    enforce: "pre",
    transform(source, id) {
      const path = id.split("?")[0].replace(/\\/g, "/");
      if (normalBuild && path.endsWith("/src/main.tsx")) {
        return { code: stripWorkerReviewBootstrap(source), map: null };
      }
      if (normalBuild && path.endsWith("/src/App.tsx")) {
        return { code: stripWorkerReviewApp(source), map: null };
      }
    },
    generateBundle(_options, bundle) {
      if (!normalBuild) return;
      for (const output of Object.values(bundle)) {
        if (output.type !== "chunk") continue;
        for (const id of Object.keys(output.modules)) {
          const path = id.replace(/\\/g, "/");
          if (path.includes("/docs/") || /\/src\/(pages\/(SmartPayoutCandidate|BankVerificationReview)\.tsx|lib\/(smartPayoutFixtures|bankVerificationReview|bulkpeWorkerReview)\.ts)$/.test(path)) {
            this.error(`Synthetic review module in normal Worker build: ${path}`);
          }
        }
      }
    },
  };
}