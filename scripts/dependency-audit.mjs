import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

function auditFindingSummary(vulnerabilities) {
  return Object.entries(vulnerabilities).map(([name, finding]) => {
    const advisories = (finding.via ?? []).map((item) => {
      if (typeof item === "string") return item;
      const label = item.title ?? item.name ?? "advisory";
      return item.url ? `${label} (${item.url})` : label;
    });
    const fix = finding.fixAvailable === false
      ? "no automatic fix available"
      : finding.fixAvailable && typeof finding.fixAvailable === "object"
        ? `fix available via ${finding.fixAvailable.name ?? "dependency update"}`
        : "fix availability unknown";
    return `${name} [${finding.severity ?? "unknown"}]: ${advisories.join("; ") || "advisory details unavailable"}; ${fix}`;
  });
}
export function assessAudit(report, production) {
  if (report?.auditReportVersion !== 2 || production?.auditReportVersion !== 2
    || !report.vulnerabilities || !production.vulnerabilities || report.error || production.error) {
    throw new Error("Invalid dependency audit response.");
  }

  const productionFindings = Object.keys(production.vulnerabilities);
  if (productionFindings.length) {
    throw new Error(`Production dependency vulnerabilities must be fixed: ${auditFindingSummary(production.vulnerabilities).slice(0, 8).join(" | ")}`);
  }

  const allFindings = Object.keys(report.vulnerabilities);
  if (allFindings.length) {
    throw new Error(`Development and production dependency vulnerabilities must be fixed: ${auditFindingSummary(report.vulnerabilities).slice(0, 8).join(" | ")}`);
  }

  return "Dependency audit: zero vulnerabilities in the full and production dependency trees.";
}

function audit(omitDev) {
  const npmCli = process.env.npm_execpath
    ?? join(dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js");
  const result = spawnSync(
    process.execPath,
    [npmCli, "audit", "--json", ...(omitDev ? ["--omit=dev"] : [])],
    // npm audit can take longer than the old one-minute ceiling on a cold
    // runner while it resolves the full advisory database. Keep a finite
    // limit, but allow enough time for the registry response to complete.
    { encoding: "utf8", timeout: 240000, maxBuffer: 5 * 1024 * 1024 },
  );

  if (result.error || ![0, 1].includes(result.status)) {
    const reason = result.error?.code ?? `exit status ${result.status ?? "unknown"}`;
    throw new Error(`Dependency audit could not complete (${reason}).`);
  }

  try {
    return JSON.parse(result.stdout);
  } catch {
    throw new Error("Dependency audit returned invalid JSON.");
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(assessAudit(audit(false), audit(true)));
}
