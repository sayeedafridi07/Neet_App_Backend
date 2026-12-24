// Keeps letters of any script (e.g. "गणित" stays "गणित"); \p{M} keeps
// combining marks such as Devanagari vowel signs, which are part of the word
export const generateSlug = (text: string) => {
  return text
    .normalize("NFC")
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{M}\p{N}\s-]/gu, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
};
