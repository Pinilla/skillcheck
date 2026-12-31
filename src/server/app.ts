import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocketServer, type WebSocket } from "ws";
import { createRooms, type Rooms } from "./rooms.ts";
import { readStaticFile } from "./static-files.ts";

export type SkillCheckServerOptions = {
  clientDir: string;
  idleRoomLifetimeMs: number;
  pingIntervalMs: number;
};

const SOCKET_PATH = "/ws";
const MAX_MESSAGE_BYTES = 1024 * 1024;

export function createSkillCheckServer(options: SkillCheckServerOptions): Server {
  const rooms = createRooms({ idleRoomLifetimeMs: options.idleRoomLifetimeMs });
  const sockets = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES });
  const server = createServer((request, response) => {
    respond(request, response, options.clientDir).catch((error: unknown) => {
      console.error(error);
      sendText(response, 500, "Something went wrong.");
    });
  });
  server.on("upgrade", (request, socket, head) => upgrade(sockets, request, socket, head));
  sockets.on("connection", (socket) => attachToRooms(rooms, socket));
  const pings = setInterval(() => pingEverySocket(sockets), options.pingIntervalMs);
  pings.unref();
  server.on("close", () => {
    clearInterval(pings);
    rooms.close();
    sockets.close();
  });
  return server;
}

function upgrade(sockets: WebSocketServer, request: IncomingMessage, socket: Duplex, head: Buffer) {
  const url = new URL(request.url ?? "/", "http://localhost");
  if (url.pathname !== SOCKET_PATH) {
    socket.destroy();
    return;
  }
  sockets.handleUpgrade(request, socket, head, (webSocket) => {
    sockets.emit("connection", webSocket, request);
  });
}

const alive = new WeakSet<WebSocket>();

function attachToRooms(rooms: Rooms, socket: WebSocket) {
  alive.add(socket);
  const session = rooms.connect({ send: (text) => socket.send(text) });
  socket.on("pong", () => alive.add(socket));
  socket.on("message", (data, isBinary) => {
    if (!isBinary) {
      session.receive(data.toString());
    }
  });
  socket.on("close", () => session.disconnect());
  socket.on("error", () => socket.terminate());
}

function pingEverySocket(sockets: WebSocketServer) {
  for (const socket of sockets.clients) {
    if (!alive.has(socket)) {
      socket.terminate();
      continue;
    }
    alive.delete(socket);
    socket.ping();
  }
}

async function respond(request: IncomingMessage, response: ServerResponse, clientDir: string) {
  const url = new URL(request.url ?? "/", "http://localhost");
  if (url.pathname === "/healthz") {
    sendText(response, 200, "ok");
  } else if (request.method === "GET" || request.method === "HEAD") {
    await sendStaticFile(response, clientDir, url.pathname);
  } else {
    sendText(response, 405, "Method not allowed.");
  }
}

async function sendStaticFile(response: ServerResponse, clientDir: string, urlPath: string) {
  const file = await readStaticFile(clientDir, urlPath);
  if (file === undefined) {
    sendText(response, 404, "Not found.");
    return;
  }
  response.writeHead(200, {
    "Content-Type": file.contentType,
    "Content-Length": file.body.length,
    "Cache-Control": file.cacheControl,
  });
  response.end(file.body);
}

function sendText(response: ServerResponse, status: number, text: string) {
  if (response.headersSent) {
    response.end();
    return;
  }
  response.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" });
  response.end(text);
}
