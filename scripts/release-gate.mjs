import { spawn } from "node:child_process";

const runSmoke = String(process.env.AFTERU_RUN_SMOKE || "").trim() === "1";
const productionUrl = String(process.env.AFTERU_PRODUCTION_URL || "").trim();

const steps = [
  {
    command: ["npm", "run", "build"],
    name: "build"
  },
  {
    command: ["npm", "run", "check"],
    name: "typecheck"
  },
  {
    command: ["npm", "run", "verify:migration"],
    name: "migration behavior"
  },
  {
    command: ["npm", "audit", "--omit=dev"],
    name: "production dependency audit"
  },
  {
    command: ["npm", "run", "audit:storage", "--workspace", "backend"],
    name: "storage audit"
  },
  {
    command: ["npm", "run", "preflight", "--workspace", "backend"],
    name: "production preflight"
  },
  ...(runSmoke ? [{
    command: ["npm", "run", "smoke:production"],
    name: "local production smoke"
  }] : []),
  ...(productionUrl !== "" ? [{
    command: ["npm", "run", "check:production-url"],
    env: { AFTERU_PRODUCTION_URL: productionUrl },
    name: "external production URL"
  }] : [])
];

function runStep(step) {
  return new Promise((resolve) => {
    const [command, ...args] = step.command;
    const child = spawn(command, args, {
      env: {
        ...process.env,
        ...(step.env || {})
      },
      stdio: "inherit"
    });

    child.once("close", (code) => {
      resolve({
        code: code ?? 1,
        name: step.name
      });
    });
    child.once("error", () => {
      resolve({
        code: 1,
        name: step.name
      });
    });
  });
}

const results = [];

for (const step of steps) {
  console.log(`\n=== ${step.name} ===`);
  results.push(await runStep(step));
}

const failed = results.filter((result) => result.code !== 0);

console.log("\n=== release gate summary ===");
for (const result of results) {
  console.log(`${result.code === 0 ? "PASS" : "FAIL"} ${result.name}`);
}

if (!runSmoke) {
  console.log("SKIP local production smoke (set AFTERU_RUN_SMOKE=1 to include it)");
}

if (productionUrl === "") {
  console.log("SKIP external production URL check (set AFTERU_PRODUCTION_URL=https://afteru.ir to include it)");
}

if (failed.length > 0) {
  process.exit(1);
}
