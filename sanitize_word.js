export function sanitizeWord(word) {
  return word.replace(/\s+/g, "_").replace(/'/g, "");
}
