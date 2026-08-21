import { buildProductionReadinessReport } from "./productionReadiness";

process.env.NODE_ENV ||= "production";

try {
  const report = await buildProductionReadinessReport();
  const failedChecks = report.checks.filter((check) => !check.ok);

  if (failedChecks.length > 0) {
    console.error("Afteru production preflight checks:");
    for (const check of failedChecks) {
      const marker = check.severity === "error" ? "BLOCKER" : "WARN";
      console.error(`- [${marker}] ${check.name}${check.detail ? `: ${check.detail}` : ""}`);
    }
  }

  if (!report.ok) {
    console.error(`Production preflight failed. Blocking checks: ${report.blockingFailures.join(", ")}`);
    process.exit(1);
  }

  if (failedChecks.length > 0) {
    console.warn("Production preflight passed with warnings.");
  } else {
    console.log("Production preflight passed.");
  }
} catch (error) {
  console.error("Production preflight crashed.");
  console.error(error);
  process.exit(1);
}
