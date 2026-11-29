import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createSkillCheckServer } from "./app.ts";

const HOST = process.env.HOST ?? "127.0.0.1";
const PORT = Number(process.env.PORT ?? 3500);
const PROJECT_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CLIENT_DIR = join(PROJECT_ROOT, "dist", "client");

createSkillCheckServer(CLIENT_DIR).listen(PORT, HOST, () => {
  console.log(`Skill Check listening on http://${HOST}:${PORT}`);
});
