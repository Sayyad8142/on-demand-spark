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
export function stripWorkerAdminApp(source: string): string {
  const stripped = stripBlock(source, 'ADMIN_IMPORT', '');
  const begin = '          {/* WORKER_REVIEW_ADMIN_ROUTES_BEGIN */}';
  const end = '          {/* WORKER_REVIEW_ADMIN_ROUTES_END */}';
  const a = stripped.indexOf(begin), b = stripped.indexOf(end);
  if (a < 0 || b < a || stripped.indexOf(begin, a + begin.length) >= 0) throw new Error('Worker Admin route boundary missing or ambiguous');
  return stripped.slice(0, a) + stripped.slice(b + end.length);
}

export function workerReviewIsolation(mode: string): Plugin {
  const normalBuild = !reviewModes.has(mode);
  const includeAdmin = mode === 'worker-diagnostics' || mode === 'development';
  return {
    name: "worker-review-isolation",
    apply: "build",
    enforce: "pre",
    transform(source, id) {
      const path = id.split("?")[0].replace(/\\/g, "/");
      if (normalBuild && path.endsWith("/src/main.tsx")) {
        return { code: stripWorkerReviewBootstrap(source), map: null };
      }
      if (path.endsWith("/src/App.tsx")) {
        let code = normalBuild ? stripWorkerReviewApp(source) : source;
        if (!includeAdmin) code = stripWorkerAdminApp(code);
        return { code, map: null };
      }
    },
    generateBundle(_options, bundle) {
      if (!normalBuild) return;
      for (const output of Object.values(bundle)) {
        if (output.type !== "chunk") continue;
        for (const id of Object.keys(output.modules)) {
          const path = id.replace(/\\/g, "/");
          if (!includeAdmin && /\/src\/(pages\/Admin(UploadQr|TokenHealth|PriorityShadow|DispatchTelemetry)|components\/AdminDiagnosticGate)\.tsx$/.test(path)) {
            this.error(`Admin diagnostic module in normal Worker build: ${path}`);
          }
          if (path.includes("/docs/") || /\/src\/(pages\/(SmartPayoutCandidate|BankVerificationReview)\.tsx|lib\/(smartPayoutFixtures|bankVerificationReview|bulkpeWorkerReview)\.ts)$/.test(path)) {
            this.error(`Synthetic review module in normal Worker build: ${path}`);
          }
        }
      }
    },
  };
}