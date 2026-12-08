const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");

const distPath = path.join(__dirname, "dist", "server.js");
const tsPath = path.join(__dirname, "src", "server.ts");

if (fs.existsSync(distPath) && process.env.NODE_ENV === "production") {
  require(distPath);
} else {
  const tsxBin = path.join(__dirname, "node_modules", ".bin", process.platform === "win32" ? "tsx.cmd" : "tsx");
  const proc = spawn(tsxBin, ["watch", tsPath], {
    stdio: "inherit",
    shell: true,
  });

  proc.on("exit", (code) => {
    process.exit(code || 0);
  });
}
