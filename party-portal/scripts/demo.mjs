// Запуск демо одинаково на Windows, macOS и Linux.
import { spawn } from "node:child_process";
const port = process.argv[2] ?? "3000";
spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "0.0.0.0", "-p", port], {
  stdio: "inherit",
  env: { ...process.env, PORTAL_MODE: "demo", DATABASE_URL: "" }, // демо никогда не трогает настоящую базу
}).on("exit", (code) => process.exit(code ?? 0));
