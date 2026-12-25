const blockedHostnames = new Set(["localhost", "metadata.google.internal", "metadata", "[::1]"]);

export function isBlockedNetworkAddress(value: string) {
  const address = value.toLocaleLowerCase().replace(/^\[|\]$/g, "").replace(/%.+$/, "");
  if (address.includes(":")) {
    return address === "::" || address === "::1" || address.startsWith("::ffff:") || /^(?:fc|fd|fe[89ab]|ff|2001:db8)/.test(address);
  }
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [a, b, c] = parts;
  return a === 0 || a === 10 || a === 127 || a >= 224
    || (a === 100 && b >= 64 && b <= 127)
    || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2))))
    || (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100)))
    || (a === 203 && b === 0 && c === 113);
}

export function canonicalizeUrl(value: string) {
  const url = new URL(value);
  url.hash = "";
  for (const key of [...url.searchParams.keys()]) if (/^(utm_|fbclid$|gclid$)/i.test(key)) url.searchParams.delete(key);
  if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/$/, "");
  return url.toString();
}

export function safePublicUrl(value: string): { ok: true; url: URL } | { ok: false; reason: string } {
  let url: URL;
  try { url = new URL(value); } catch { return { ok: false, reason: "The source URL is invalid." }; }
  if (url.protocol !== "http:" && url.protocol !== "https:") return { ok: false, reason: "Only HTTP and HTTPS sources are allowed." };
  if (url.username || url.password) return { ok: false, reason: "URLs with embedded credentials are not allowed." };
  const host = url.hostname.toLowerCase().replace(/\.+$/, "");
  if (!host || blockedHostnames.has(host) || host.endsWith(".localhost") || isBlockedNetworkAddress(host) || host.endsWith(".local") || host.endsWith(".internal")) {
    return { ok: false, reason: "Local, private, and metadata addresses are blocked." };
  }
  return { ok: true, url };
}
