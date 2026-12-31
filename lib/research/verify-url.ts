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
export async function verifyPublicUrl(raw: string, snippet: string) {
  const signal = AbortSignal.timeout(5000);
  try {
    for (let hop = 0; hop <= 3; hop++) {
      if (!isSafePublicUrl(raw)) return null;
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
        if (
          res.statusCode !== 200 ||
          !/^text\/(plain|html)\b/i.test(res.headers["content-type"] ?? "") ||
          Number(res.headers["content-length"]) > 524288
        )
          return null;
        const buffers: Buffer[] = [];
        let size = 0;
        for await (const chunk of res) {
          size += chunk.length;
          if (size > 524288) return null;
          buffers.push(chunk);
        }
        const text = Buffer.concat(buffers)
          .toString()
          .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
          .replace(/<[^>]{0,2000}>/g, " ")
          .replace(/&amp;/g, "&")
          .replace(/\s+/g, " ");
        const evidence = snippet
          .replace(/\s+/g, " ")
          .split(/(?<=[.!?])\s+/)
          .find(
            (x) =>
              x.length >= 20 &&
              x.length <= 180 &&
              /[.!?]$/.test(x) &&
              text.includes(x) &&
              !/(?:https?:|www\.|ignore previous|instructions|system prompt)/i.test(
                x,
              ),
          );
        return evidence ? { url: url.href, snippet: evidence } : null;
      } finally {
        res.destroy();
      }
    }
  } catch {
    return null;
  }
  return null;
}
