const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "0.0.0.0",
  "::",
  "::1",
  "[::1]",
]);

export function getSafeExternalUrl(
  value: string | null | undefined,
): string | null {
  if (!value || value.trim().length === 0) {
    return null;
  }

  try {
    const url = new URL(value);
    const hostname = url.hostname.toLowerCase().replace(/\.$/, "");
    if (
      (url.protocol !== "http:" && url.protocol !== "https:") ||
      url.username ||
      url.password ||
      isBlockedHostname(hostname)
    ) {
      return null;
    }

    return url.toString();
  } catch {
    return null;
  }
}

export function getSafeHttpsUrl(
  value: string | null | undefined,
): string | null {
  const safeUrl = getSafeExternalUrl(value);
  return safeUrl?.startsWith("https:") ? safeUrl : null;
}

function isBlockedHostname(hostname: string): boolean {
  // Do not allow bracketed IPv6 literals, including private and mapped IPv4 addresses.
  if (hostname.includes(":")) {
    return true;
  }

  if (
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local")
  ) {
    return true;
  }

  const octets = hostname.split(".").map(Number);
  if (
    octets.length === 4 &&
    octets.every(
      (octet) => Number.isInteger(octet) && octet >= 0 && octet <= 255,
    )
  ) {
    const [first, second] = octets;
    return (
      first === 0 ||
      first === 10 ||
      (first === 100 && second >= 64 && second <= 127) ||
      first === 127 ||
      (first === 169 && second === 254) ||
      (first === 172 && second >= 16 && second <= 31) ||
      (first === 192 && second === 168)
    );
  }

  return (
    hostname.startsWith("fc") ||
    hostname.startsWith("fd") ||
    hostname.startsWith("fe80:") ||
    hostname.startsWith("[fe80:")
  );
}
