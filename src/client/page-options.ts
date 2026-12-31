export function fixedSeed(): number | undefined {
  const seed = pageParameter("seed");
  return seed === undefined ? undefined : Number(seed);
}

export function roomCodeInAddress(): string | undefined {
  return pageParameter("room")?.toUpperCase();
}

export function addressWithRoom(code: string | undefined): string {
  const url = new URL(window.location.href);
  if (code === undefined) {
    url.searchParams.delete("room");
  } else {
    url.searchParams.set("room", code);
  }
  return url.toString();
}

export function shareLink(code: string): string {
  const url = new URL(window.location.origin);
  url.searchParams.set("room", code);
  return url.toString();
}

function pageParameter(name: string): string | undefined {
  return new URLSearchParams(window.location.search).get(name) ?? undefined;
}
