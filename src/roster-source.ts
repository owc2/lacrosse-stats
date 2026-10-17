export const ROSTER_TEXT_LIMIT = 250000;
// Overlap preserves records split at a boundary. UTF-8 bytes bound worst-case model input.
export function rosterChunks(text: string): string[] {
  const chunks: string[] = [];
  let current = "",
    bytes = 0;
  for (const char of text) {
    const length = new TextEncoder().encode(char).length;
    if (bytes + length > 16000) {
      chunks.push(current);
      current = current.slice(-1000);
      bytes = new TextEncoder().encode(current).length;
    }
    current += char;
    bytes += length;
  }
  if (current.trim()) chunks.push(current);
  return chunks;
}
