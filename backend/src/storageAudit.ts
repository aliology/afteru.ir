import { buildStorageIntegrityReport } from "./storageIntegrity";

try {
  const report = await buildStorageIntegrityReport();
  const failedIssues = report.issues.filter((entry) => entry.severity === "error");
  const warningIssues = report.issues.filter((entry) => entry.severity === "warning");

  console.log(`Storage root: ${report.summary.storageRoot}`);
  console.log(`Users: ${report.summary.users}`);
  console.log(`Groups: ${report.summary.groups}`);
  console.log(`Message files: ${report.summary.messageFiles}`);
  console.log(`Messages: ${report.summary.messages}`);

  if (report.issues.length > 0) {
    console.error("Storage integrity issues:");
    for (const entry of report.issues.slice(0, 200)) {
      const marker = entry.severity === "error" ? "BLOCKER" : "WARN";
      console.error(`- [${marker}] ${entry.type}: ${entry.detail}`);
    }

    if (report.issues.length > 200) {
      console.error(`...and ${report.issues.length - 200} more issues.`);
    }
  }

  console.log(`Errors: ${failedIssues.length}`);
  console.log(`Warnings: ${warningIssues.length}`);

  if (!report.ok) {
    process.exit(1);
  }
} catch (error) {
  console.error("Storage integrity audit crashed.");
  console.error(error);
  process.exit(1);
}
