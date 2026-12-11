/** Read a Latin-1 tEXt chunk from a PNG data URL. */
export function readPngTextChunk(dataUrl: string, keyword: string): string {
  const comma = dataUrl.indexOf(",");
  if (comma < 0) return "";
  let buf: Buffer;
  try {
    buf = Buffer.from(dataUrl.slice(comma + 1), "base64");
  } catch {
    return "";
  }
  const sig = "\x89PNG\r\n\x1a\n";
  if (buf.length < 8 || buf.toString("latin1", 0, 8) !== sig) return "";
  let offset = 8;
  while (offset + 12 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString("ascii", offset + 4, offset + 8);
    const start = offset + 8;
    const end = start + length;
    if (end + 4 > buf.length) break;
    if (type === "tEXt") {
      const chunk = buf.subarray(start, end);
      const nul = chunk.indexOf(0);
      if (nul > 0 && chunk.subarray(0, nul).toString("latin1") === keyword) {
        return chunk.subarray(nul + 1).toString("latin1");
      }
    }
    offset = end + 4;
  }
  return "";
}
