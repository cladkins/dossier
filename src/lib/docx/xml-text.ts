// Text pasted from Word or a PDF can carry control characters. A page or a PDF
// ignores them, but XML can't hold them, and Word calls the file corrupt.

/** Line and page breaks of other programs: a space, so the words around them stay apart. */
const BREAKS = /[\u000b\u000c]/g;

/** Everything else XML 1.0 has no place for. */
const NOT_XML = /[\u0000-\u0008\u000e-\u001f\ufffe\uffff]/g;

/** `value` with every string in it, at any depth, safe to write as XML. */
export function xmlText<T>(value: T): T {
  if (typeof value === "string") return value.replace(BREAKS, " ").replace(NOT_XML, "") as T;
  if (Array.isArray(value)) return value.map(xmlText) as T;
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, xmlText(entry)])) as T;
  }
  return value;
}
