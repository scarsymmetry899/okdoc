/** Warn when a printed name's last word is not part of the open case name. */
export function uploadNameWarning(
  printedName: string | undefined,
  openName: string
): string | undefined {
  const said = (printedName || "")
    .replace(/\d+\s*y(?:ears?)?\b/gi, "")
    .replace(/[/,].*$/, "")
    .trim();
  const saidParts = said
    .toLowerCase()
    .split(/\s+/)
    .filter((part) => part.length > 2 && !["mrs", "smt", "shri"].includes(part));
  const openParts = openName
    .toLowerCase()
    .split(/\s+/)
    .filter((part) => part.length > 2);
  if (saidParts.length < 2 || openParts.length < 2) return undefined;
  const saidLast = saidParts[saidParts.length - 1];
  if (openParts.includes(saidLast)) return undefined;
  return `This file names ${said}, but the open case is ${openName}. Check the patient before you act on it.`;
}
