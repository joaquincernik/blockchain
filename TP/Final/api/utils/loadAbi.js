import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.join(path.dirname(__filename), "..");

export function loadAbi(relPath) {
  const raw = fs.readFileSync(path.join(__dirname, relPath), "utf8");
  return JSON.parse(raw).abi;
}
