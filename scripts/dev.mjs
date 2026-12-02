import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
const node = process.execPath;
const backend = spawn(node, ["--watch", "--import", "tsx", "src/server.ts"], {
  cwd: `${root}/backend-node`,
  stdio: "inherit",
});
const frontend = spawn(
  node,
  ["node_modules/next/dist/bin/next", "dev", "-p", "3000"],
  { cwd: `${root}/frontend-next`, stdio: "inherit" },
);
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of [backend, frontend]) {
    if (process.platform === "win32" && child.pid)
      spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"], {
        stdio: "ignore",
      });
    else child.kill("SIGTERM");
  }
  process.exitCode = code;
}
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
backend.on("exit", (code) => stop(code ?? 1));
frontend.on("exit", (code) => stop(code ?? 1));
