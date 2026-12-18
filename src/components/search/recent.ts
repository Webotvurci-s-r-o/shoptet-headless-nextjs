const KEY = "vitrina:recent-searches";
const MAX = 5;

export function readRecent(): string[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string").slice(0, MAX) : [];
  } catch {
    return [];
  }
}

function write(list: string[]): string[] {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // storage unavailable (private mode): history is a nicety only
  }
  return list;
}

export function addRecent(query: string): string[] {
  const q = query.trim();
  if (q.length < 2) return readRecent();
  return write([q, ...readRecent().filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, MAX));
}

export function removeRecent(query: string): string[] {
  return write(readRecent().filter((x) => x !== query));
}

export function clearRecent(): string[] {
  return write([]);
}
