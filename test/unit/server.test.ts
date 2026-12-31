import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { createSkillCheckServer } from "../../src/server/app.ts";

describe("server", () => {
  let clientDir: string;
  let server: Server;
  let baseUrl: string;

  before(async () => {
    clientDir = await mkdtemp(join(tmpdir(), "skillcheck-client-"));
    await writeFile(join(clientDir, "index.html"), "<title>Skill Check</title>");
    await writeFile(join(clientDir, "main-ABCD1234.js"), "console.log(1);");
    server = createSkillCheckServer({
      clientDir,
      idleRoomLifetimeMs: 60_000,
      pingIntervalMs: 60_000,
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await rm(clientDir, { recursive: true, force: true });
  });

  test("health check answers ok", async () => {
    const response = await fetch(`${baseUrl}/healthz`);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), "ok");
  });

  test("root serves the index page and asks browsers to revalidate it", async () => {
    const response = await fetch(`${baseUrl}/`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "text/html; charset=utf-8");
    assert.equal(response.headers.get("cache-control"), "no-cache");
    assert.equal(await response.text(), "<title>Skill Check</title>");
  });

  test("hashed bundles are cached for a year", async () => {
    const response = await fetch(`${baseUrl}/main-ABCD1234.js`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "public, max-age=31536000, immutable");
  });

  test("a missing file is a 404", async () => {
    const response = await fetch(`${baseUrl}/nothing-here.js`);
    assert.equal(response.status, 404);
  });

  test("an encoded path outside the client folder is a 404", async () => {
    const response = await fetch(`${baseUrl}/..%2f..%2fetc%2fpasswd`);
    assert.equal(response.status, 404);
  });

  test("a malformed path is a 404", async () => {
    const response = await fetch(`${baseUrl}/%E0%A4%A`);
    assert.equal(response.status, 404);
  });

  test("a room can be created over the game's WebSocket", async () => {
    const socket = new WebSocket(`${baseUrl.replace("http", "ws")}/ws`);
    const reply = new Promise<unknown>((resolve) => {
      socket.addEventListener("message", (event) => resolve(JSON.parse(String(event.data))));
    });
    socket.addEventListener("open", () => socket.send(JSON.stringify({ type: "create-room" })));
    const message = (await reply) as { type: string; room: { code: string } };
    socket.close();
    assert.equal(message.type, "room");
    assert.match(message.room.code, /^[A-Z2-9]{4}$/);
  });

  test("a WebSocket on any other path is refused", async () => {
    const socket = new WebSocket(`${baseUrl.replace("http", "ws")}/elsewhere`);
    const outcome = await new Promise<string>((resolve) => {
      socket.addEventListener("open", () => resolve("open"));
      socket.addEventListener("error", () => resolve("error"));
    });
    assert.equal(outcome, "error");
  });

  test("a POST is refused", async () => {
    const response = await fetch(`${baseUrl}/`, { method: "POST" });
    assert.equal(response.status, 405);
  });
});
