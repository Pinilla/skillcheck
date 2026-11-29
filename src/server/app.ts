import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { readStaticFile } from "./static-files.ts";

export function createSkillCheckServer(clientDir: string): Server {
  return createServer((request, response) => {
    respond(request, response, clientDir).catch((error: unknown) => {
      console.error(error);
      sendText(response, 500, "Something went wrong.");
    });
  });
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
