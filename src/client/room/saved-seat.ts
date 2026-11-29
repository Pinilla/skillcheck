const NAME_KEY = "skillcheck-name";

export function storedPlayerId(roomCode: string): string | undefined {
  return readStorage(() => sessionStorage.getItem(seatKey(roomCode)));
}

export function rememberPlayerId(roomCode: string, playerId: string) {
  writeStorage(() => sessionStorage.setItem(seatKey(roomCode), playerId));
}

export function forgetPlayerId(roomCode: string) {
  writeStorage(() => sessionStorage.removeItem(seatKey(roomCode)));
}

export function storedName(): string {
  return readStorage(() => localStorage.getItem(NAME_KEY)) ?? "";
}

export function rememberName(name: string) {
  writeStorage(() => localStorage.setItem(NAME_KEY, name.trim()));
}

function seatKey(roomCode: string): string {
  return `skillcheck-seat-${roomCode}`;
}

function readStorage(read: () => string | null): string | undefined {
  try {
    return read() ?? undefined;
  } catch {
    return undefined;
  }
}

function writeStorage(write: () => void) {
  try {
    write();
  } catch {
    return;
  }
}
