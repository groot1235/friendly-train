import { lookup } from "node:dns/promises";
import { isIPv4, BlockList } from "node:net";
import http from "node:http";
import https from "node:https";

// Accept public IPv4 only. Pin the validated address while preserving TLS hostname checks.
const blocked = new BlockList();
for (const cidr of [
  "0.0.0.0/8",
  "10.0.0.0/8",
  "100.64.0.0/10",
  "127.0.0.0/8",
  "169.254.0.0/16",
  "172.16.0.0/12",
  "192.0.0.0/24",
  "192.0.2.0/24",
  "192.88.99.0/24",
  "192.168.0.0/16",
  "198.18.0.0/15",
  "198.51.100.0/24",
  "203.0.113.0/24",
  "224.0.0.0/3",
  "168.63.129.16/32",
]) {
  const [ip, bits] = cidr.split("/");
  blocked.addSubnet(ip, Number(bits));
}
export function isSafePublicUrl(raw: string) {
  try {
    const u = new URL(raw);
    const h = u.hostname.replace(/\.$/, "");
    return (
      raw.length <= 2048 &&
      /^https?:$/.test(u.protocol) &&
      !u.username &&
      !u.password &&
      !u.port &&
      h.includes(".") &&
      !h.includes(":") &&
      !/(^|\.)(local|localhost|internal|home|lan)$/.test(h) &&
      (!isIPv4(h) || !blocked.check(h))
    );
  } catch {
    return false;
  }
}
async function open(url: URL, signal: AbortSignal) {
  const records = await lookup(url.hostname, { all: true, family: 4 });
  if (
    !records.length ||
    records.some((r) => !isIPv4(r.address) || blocked.check(r.address))
  )
    throw new Error("Nonpublic address");
  return new Promise<http.IncomingMessage>((resolve, reject) => {
    const transport = url.protocol === "https:" ? https : http;
    transport
      .get(
        url,
        {
          signal,
          family: 4,
          agent: false,
          lookup: (_host, _options, cb) => cb(null, records[0].address, 4),
          headers: {
            "Accept-Encoding": "identity",
            Accept: "text/html,text/plain",
          },
        },
        resolve,
      )
      .on("error", reject);
  });
}
export type VerifyRejectReason =
  | "unsafe_url"
  | "too_many_redirects"
  | "non_200"
  | "content_type"
  | "too_large"
  | "no_snippet_match"
  | "timeout"
  | "network_error";

export interface VerifiedEvidence {
  url: string;
  snippet: string;
}

export interface VerifyUrlOutcome {
  result: VerifiedEvidence | null;
  reason: VerifyRejectReason | null;
}

const MAX_BODY_BYTES = 2 * 1024 * 1024;
const MAX_REDIRECT_HOPS = 5;

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "-",
  mdash: "-",
  hellip: "...",
  lsquo: "'",
  rsquo: "'",
  ldquo: '"',
  rdquo: '"',
  bull: " ",
  middot: " ",
};

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-f]+);/gi, (match, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code >= 0x20 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : match;
    })
    .replace(/&#(\d+);/g, (match, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code >= 0x20 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : match;
    })
    .replace(/&([a-z]+);/gi, (match, name: string) => {
      const key = name.toLowerCase();
      return Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, key)
        ? NAMED_ENTITIES[key]
        : match;
    });
}

function normalizeTypography(input: string): string {
  return input
    .replace(/[\u2018\u2019\u201A\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u2033]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u00A0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanSnippetCandidate(input: string): string {
  return normalizeTypography(
    decodeHtmlEntities(input)
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/[*_`#>]+/g, " "),
  );
}

export function canonicalizeForMatch(input: string): string {
  return normalizeTypography(input)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractVisibleText(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<(script|style|noscript|svg)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
      .replace(
        /<\/?(?:p|div|h[1-6]|li|article|section|header|footer|main|body)\b[^>]*>/gi,
        "\u0000",
      )
      .replace(/<br\b[^>]*>/gi, " ")
      .replace(/<[^>]{0,2000}>/g, ""),
  );
}

function findVerifiedSentence(
  pageText: string,
  snippet: string,
  rank: (text: string) => number,
): string | null {
  let best = 0;
  let selected: string | null = null;
  // Compare complete sentences, including signs, decimals and negation.
  const sentences = (s: string) => s.split(/(?<!\b(?:Inc|Co|Ltd|Corp|Dr|St|[A-Z])\.)(?<=[.!?])\s+/);
  const wanted = new Set(sentences(cleanSnippetCandidate(snippet)));
  for (const block of pageText.split("\u0000")) {
    for (const text of sentences(normalizeTypography(block))) {
      if (
        text.length >= 20 &&
        text.length <= 220 &&
        /[.!?]$/.test(text) &&
        !/(?:https?:|www\.|ignore previous|instructions|system prompt)/i.test(
          text,
        ) &&
        wanted.delete(text)
      ) {
        const score = rank(text);
        if (score > best) {
          best = score;
          selected = text;
        }
      }
    }
  }
  return selected;
}

export async function verifyPublicUrlWithReason(
  raw: string,
  snippet: string,
  rank: (text: string, url: string) => number = () => 1,
): Promise<VerifyUrlOutcome> {
  const signal = AbortSignal.timeout(5000);
  try {
    for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop++) {
      if (!isSafePublicUrl(raw)) {
        return { result: null, reason: "unsafe_url" };
      }
      const url = new URL(raw);
      const res = await Promise.race([
        open(url, signal),
        new Promise<never>((_, reject) =>
          signal.addEventListener("abort", () => reject(new Error("Timeout")), {
            once: true,
          }),
        ),
      ]);
      try {
        if (
          [301, 302, 303, 307, 308].includes(res.statusCode ?? 0) &&
          res.headers.location
        ) {
          raw = new URL(res.headers.location, url).href;
          continue;
        }
        if (res.statusCode !== 200) {
          return { result: null, reason: "non_200" };
        }
        if (!/^text\/(plain|html)\b/i.test(res.headers["content-type"] ?? "")) {
          return { result: null, reason: "content_type" };
        }
        if (Number(res.headers["content-length"]) > MAX_BODY_BYTES) {
          return { result: null, reason: "too_large" };
        }
        const buffers: Buffer[] = [];
        let size = 0;
        for await (const chunk of res) {
          size += chunk.length;
          if (size > MAX_BODY_BYTES) {
            return { result: null, reason: "too_large" };
          }
          buffers.push(chunk);
        }
        const text = extractVisibleText(
          Buffer.concat(buffers).toString("utf8"),
        );
        const evidence = findVerifiedSentence(text, snippet, (sentence) =>
          rank(sentence, url.href),
        );
        return evidence
          ? { result: { url: url.href, snippet: evidence }, reason: null }
          : { result: null, reason: "no_snippet_match" };
      } finally {
        res.destroy();
      }
    }
    return { result: null, reason: "too_many_redirects" };
  } catch (error: unknown) {
    if (error instanceof Error && error.message === "Timeout") {
      return { result: null, reason: "timeout" };
    }
    return { result: null, reason: "network_error" };
  }
}

export async function verifyPublicUrl(
  raw: string,
  snippet: string,
): Promise<VerifiedEvidence | null> {
  const outcome = await verifyPublicUrlWithReason(raw, snippet);
  return outcome.result;
}
