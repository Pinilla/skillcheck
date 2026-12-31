import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createSkillCheckServer } from "./app.ts";

const HOST = process.env.HOST ?? "127.0.0.1";
const PORT = Number(process.env.PORT ?? 3500);
const PROJECT_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CLIENT_DIR = join(PROJECT_ROOT, "dist", "client");

const IDLE_ROOM_LIFETIME_MS = 30 * 60 * 1000;
const PING_INTERVAL_MS = 30 * 1000;

const server = createSkillCheckServer({
  clientDir: CLIENT_DIR,
  idleRoomLifetimeMs: IDLE_ROOM_LIFETIME_MS,
  pingIntervalMs: PING_INTERVAL_MS,
});

server.listen(PORT, HOST, () => {
  console.log(`Skill Check listening on http://${HOST}:${PORT}`);
});
