/** How many bytes, in the unit that reads best, as "38 MB"; a megabyte is 1,000,000 bytes, as macOS's Finder counts. */
export function byteLengthInWords(byteLength: number): string {
  if (byteLength < 1000) return byteLength === 1 ? "1 byte" : `${byteLength} bytes`;
  const units = ["KB", "MB", "GB", "TB"];
  let scaled = byteLength / 1000;
  let unitIndex = 0;
  while (scaled >= 1000 && unitIndex < units.length - 1) {
    scaled /= 1000;
    unitIndex += 1;
  }
  return `${scaled < 10 ? scaled.toFixed(1).replace(/\.0$/, "") : Math.round(scaled)} ${units[unitIndex]}`;
}
