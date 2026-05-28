const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");

function loadEnv() {
  const envPath = path.join(ROOT, ".env");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const [key, ...valueParts] = trimmed.split("=");
    if (!process.env[key]) process.env[key] = valueParts.join("=").trim();
  }
}

loadEnv();

module.exports = {
  ROOT,
  PORT: Number(process.env.PORT || 3000),
  PUBLIC_DIR: path.join(ROOT, "public"),
  DATA_DIR: path.join(ROOT, "data"),
  DB_PATH: path.join(ROOT, "data", "ghost-coach-db.json"),
  MAX_IMAGE_BYTES: 5 * 1024 * 1024,
  GEMINI_MODELS: (process.env.GEMINI_MODEL || "gemini-2.5-flash,gemini-2.0-flash,gemini-flash-latest")
    .split(",")
    .map(model => model.trim())
    .filter(Boolean)
};
