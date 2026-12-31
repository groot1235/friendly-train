const VERIFY_TIMEOUT_MS = 5_000;

function isPrivateOrReservedIpv4(host: string): boolean {
  const parts = host.split(".");
  if (parts.length !== 4) return false;

  const octets = parts.map((p) => Number(p));
  if (
    octets.some(
      (n) => !Number.isInteger(n) || n < 0 || n > 255
    )
  ) {
    return false;
  }

  const [a, b] = octets;

  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // Link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
  if (a === 192 && b === 168) return true; // RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // Multicast & reserved

  return false;
}

function isPrivateOrReservedIpv6(host: string): boolean {
  const lower = host.toLowerCase().replace(/^\[|\]$/g, "");
  if (lower === "::" || lower === "::1") return true;
  if (lower.startsWith("fe80:")) return true; // Link-local
  if (lower.startsWith("fc") || lower.startsWith("fd")) return true; // Unique local
  if (lower.startsWith("::ffff:")) {
    const mapped = lower.slice("::ffff:".length);
    if (isPrivateOrReservedIpv4(mapped)) return true;
  }
  return false;
}

export function isSafePublicUrl(rawUrl: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return false;
  }

  if (parsed.username || parsed.password) {
    return false;
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!hostname) return false;

  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  ) {
    return false;
  }

  if (hostname.includes(":")) {
    return !isPrivateOrReservedIpv6(hostname);
  }

  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname)) {
    return !isPrivateOrReservedIpv4(hostname);
  }

  return hostname.includes(".");
}

export async function verifyPublicUrl(url: string): Promise<boolean> {
  if (!isSafePublicUrl(url)) {
    return false;
  }

  const checkResponse = (res: Response): boolean => {
    const finalUrl = res.url || url;
    if (!isSafePublicUrl(finalUrl)) {
      return false;
    }
    return res.status >= 200 && res.status < 400;
  };

  try {
    const headRes = await fetch(url, {
      method: "HEAD",
      redirect: "follow",
      signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
    });

    if (headRes.status !== 405 && headRes.status !== 403) {
      return checkResponse(headRes);
    }

    // Retry once with a lightweight ranged GET when servers reject HEAD.
    const getRes = await fetch(url, {
      method: "GET",
      headers: { Range: "bytes=0-1024" },
      redirect: "follow",
      signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
    });

    const ok = checkResponse(getRes);
    await getRes.body?.cancel().catch(() => undefined);
    return ok;
  } catch {
    return false;
  }
}
