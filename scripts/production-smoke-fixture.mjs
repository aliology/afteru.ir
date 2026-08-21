import { spawn } from "node:child_process";
import { chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const fixtureRoot = await mkdtemp(join(tmpdir(), "afteru-production-smoke-"));
const storageRoot = join(fixtureRoot, "storage");
const wrongStorageRoot = join(fixtureRoot, "wrong-storage");
const ffmpegStub = join(fixtureRoot, "ffmpeg-smoke-stub");

async function createFixture() {
  await Promise.all([
    "cache",
    "messages",
    "push-queue",
    "recent",
    "sessions",
    "voices"
  ].map((directory) => mkdir(join(storageRoot, directory), { recursive: true })));
  await mkdir(wrongStorageRoot, { recursive: true });
  await Promise.all([
    writeFile(join(storageRoot, "groups.json"), "[]\n", { mode: 0o600 }),
    writeFile(join(storageRoot, "users.json"), "[]\n", { mode: 0o600 }),
    writeFile(join(storageRoot, "server_fallback.key"), "smoke-fixture-key\n", { mode: 0o600 }),
    writeFile(ffmpegStub, "#!/bin/sh\nexit 0\n", { mode: 0o700 })
  ]);
  await chmod(ffmpegStub, 0o700);
}

function productionEnvironment() {
  return {
    ...process.env,
    AFTERU_REQUIRE_READY_ON_START: "1",
    AFTERU_LEGACY_STORAGE_DIR: storageRoot,
    AFTERU_USER_STORAGE_MODE: "json",
    AFTERU_WRITER_INSTANCES: "1",
    CHAT_FFMPEG_BIN: ffmpegStub,
    CHAT_STORAGE_DIR: storageRoot,
    NODE_ENV: "production"
  };
}

function verifyMismatchedStorageIsBlocked() {
  return new Promise((resolve, reject) => {
    const child = spawn("npm", ["run", "preflight", "--workspace", "backend"], {
      env: {
        ...productionEnvironment(),
        AFTERU_LEGACY_STORAGE_DIR: wrongStorageRoot
      },
      stdio: ["ignore", "pipe", "pipe"]
    });
    let output = "";
    child.stdout.on("data", (chunk) => {
      output += String(chunk);
    });
    child.stderr.on("data", (chunk) => {
      output += String(chunk);
    });
    child.once("error", reject);
    child.once("close", (code) => {
      if (code === 0 || !output.includes("nodeAndPhpUseSameStorageRoot")) {
        reject(new Error("production preflight did not reject mismatched Node/PHP storage roots"));
        return;
      }
      resolve();
    });
  });
}

function runSmoke() {
  return new Promise((resolve, reject) => {
    const child = spawn("npm", ["run", "smoke:production"], {
      env: productionEnvironment(),
      stdio: "inherit"
    });
    child.once("error", reject);
    child.once("close", (code) => resolve(code ?? 1));
  });
}

let exitCode = 1;
try {
  await createFixture();
  await verifyMismatchedStorageIsBlocked();
  exitCode = await runSmoke();
} finally {
  await rm(fixtureRoot, { force: true, recursive: true });
}

process.exitCode = exitCode;
