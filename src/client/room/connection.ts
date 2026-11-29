import type { ClientMessage, ServerMessage } from "../../game/protocol.ts";

export type ConnectionHandlers = {
  onOpen(): void;
  onMessage(message: ServerMessage): void;
  onLost(): void;
};

export type Connection = {
  send(message: ClientMessage): void;
  close(): void;
};

const RETRY_DELAYS_MS = [500, 1000, 2000, 4000];

export function openConnection(handlers: ConnectionHandlers): Connection {
  let socket: WebSocket | undefined;
  let retries = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let closed = false;

  function open() {
    const opened = new WebSocket(socketAddress());
    socket = opened;
    opened.addEventListener("open", () => {
      retries = 0;
      handlers.onOpen();
    });
    opened.addEventListener("message", (event) => {
      handlers.onMessage(JSON.parse(String(event.data)) as ServerMessage);
    });
    opened.addEventListener("close", () => reconnectLater(opened));
  }

  function reconnectLater(lost: WebSocket) {
    if (closed || socket !== lost) {
      return;
    }
    socket = undefined;
    handlers.onLost();
    const delay = RETRY_DELAYS_MS[Math.min(retries, RETRY_DELAYS_MS.length - 1)];
    retries += 1;
    retryTimer = setTimeout(open, delay);
  }

  open();
  return {
    send(message) {
      if (socket?.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify(message));
      }
    },
    close() {
      closed = true;
      clearTimeout(retryTimer);
      socket?.close();
      socket = undefined;
    },
  };
}

function socketAddress(): string {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/ws`;
}
