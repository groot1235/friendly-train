import { createHash, randomBytes } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import {
  messageSchema,
  tokenSchema,
  type Provider,
} from "./validators/mailbox";
import { encryptSecret, decryptSecret } from "./crypto";

export const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex");
export const random = () => randomBytes(32).toString("base64url");
export function config(provider: Provider) {
  const google = provider === "gmail",
    prefix = provider.toUpperCase();
  const client_id = process.env[prefix + "_CLIENT_ID"],
    client_secret = process.env[prefix + "_CLIENT_SECRET"],
    redirect_uri = process.env[prefix + "_CALLBACK"];
  const base = process.env.NEXT_PUBLIC_APP_URL;
  if (
    process.env[prefix + "_DRAFTS"] !== "true" ||
    !client_id ||
    !client_secret ||
    !base ||
    !redirect_uri ||
    redirect_uri !== base + "/api/mailbox/" + provider ||
    !URL.canParse(base) ||
    new URL(base).origin !== base ||
    !(base.startsWith("https://") || base === "http://localhost:3000")
  )
    return null;
  try {
    encryptSecret("check", "mailbox");
  } catch {
    return null;
  }
  const ms = "https://login.microsoftonline.com/common/oauth2/v2.0/";
  return {
    client_id,
    client_secret,
    redirect_uri,
    auth: google
      ? "https://accounts.google.com/o/oauth2/v2/auth"
      : ms + "authorize",
    token: google ? "https://oauth2.googleapis.com/token" : ms + "token",
    scope: google
      ? "openid email https://www.googleapis.com/auth/gmail.compose"
      : "openid email offline_access https://graph.microsoft.com/Mail.ReadWrite",
  };
}
export function consent(provider: Provider, state: string, verifier: string) {
  const cfg = config(provider);
  if (!cfg) throw Error("Disabled");
  return (
    cfg.auth +
    "?" +
    new URLSearchParams({
      client_id: cfg.client_id,
      redirect_uri: cfg.redirect_uri,
      response_type: "code",
      scope: cfg.scope,
      state,
      nonce: digest(state),
      prompt: "consent",
      code_challenge_method: "S256",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      ...(provider === "gmail" ? { access_type: "offline" } : {}),
    })
  );
}
export type Credentials = {
  access: string;
  refresh: string;
  expires: number;
  email: string;
};
export const unpack = (encrypted: string, context: string): Credentials =>
  JSON.parse(decryptSecret(encrypted, context));
async function exchange(provider: Provider, params: Record<string, string>) {
  const cfg = config(provider);
  if (!cfg) throw Error("Disabled");
  const res = await fetch(cfg.token, {
    method: "POST",
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
    body: new URLSearchParams({
      client_id: cfg.client_id,
      client_secret: cfg.client_secret,
      ...params,
    }),
  });
  if (!res.ok) throw Error("Reconnect required");
  return tokenSchema.parse(await res.json());
}
export async function authorize(
  provider: Provider,
  state: string,
  code: string,
  verifier: string,
) {
  const cfg = config(provider);
  if (!cfg) throw Error("Disabled");
  const tokens = await exchange(provider, {
    grant_type: "authorization_code",
    redirect_uri: cfg.redirect_uri,
    code,
    code_verifier: verifier,
  });
  if (!tokens.refresh_token || !tokens.id_token)
    throw Error("Consent incomplete");
  const google = provider === "gmail";
  const jwks = createRemoteJWKSet(
    new URL(
      google
        ? "https://www.googleapis.com/oauth2/v3/certs"
        : "https://login.microsoftonline.com/common/discovery/v2.0/keys",
    ),
  );
  const { payload: p } = await jwtVerify(tokens.id_token, jwks, {
    audience: cfg.client_id,
    algorithms: ["RS256"],
    requiredClaims: ["exp", "sub", "iss", "iat"],
  });
  if (
    p.nonce !== digest(state) ||
    typeof p.email !== "string" ||
    !p.sub ||
    (google
      ? !["https://accounts.google.com", "accounts.google.com"].includes(
          p.iss ?? "",
        ) || p.email_verified !== true
      : !/^[a-f\d-]{36}$/i.test(String(p.tid)) ||
        p.iss !== "https://login.microsoftonline.com/" + p.tid + "/v2.0")
  )
    throw Error("Identity mismatch");
  return {
    identity: digest(
      provider + ":" + (google ? "google" : p.tid) + ":" + p.sub,
    ),
    credentials: {
      email: p.email,
      access: tokens.access_token,
      refresh: tokens.refresh_token,
      expires: Date.now() + tokens.expires_in * 1000,
    },
  };
}
export async function refresh(provider: Provider, c: Credentials) {
  const t = await exchange(provider, {
    grant_type: "refresh_token",
    refresh_token: c.refresh,
  });
  return {
    ...c,
    access: t.access_token,
    refresh: t.refresh_token ?? c.refresh,
    expires: Date.now() + t.expires_in * 1000,
  };
}
export function draftRequest(
  provider: Provider,
  input: { to: string; subject: string; body: string },
) {
  const { to, subject, body } = messageSchema.parse(input);
  if (provider === "outlook")
    return {
      url: "https://graph.microsoft.com/v1.0/me/messages",
      data: {
        subject,
        body: { contentType: "Text", content: body },
        toRecipients: [{ emailAddress: { address: to } }],
      },
    };
  // Fold on Unicode scalar boundaries, keeping each encoded word under 75 bytes.
  const chunks: string[] = [];
  let word = "";
  for (const char of subject) {
    if (Buffer.byteLength(word + char) > 42) {
      chunks.push(word);
      word = "";
    }
    word += char;
  }
  const encoded = [...chunks, word]
    .map((s) => "=?UTF-8?B?" + Buffer.from(s).toString("base64") + "?=")
    .join("\r\n ");
  const mime = [
    "To: " + to,
    "Subject: " + encoded,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    Buffer.from(body.replace(/\r\n?|\n/g, "\r\n"))
      .toString("base64")
      .match(/.{1,76}/g)
      ?.join("\r\n"),
  ].join("\r\n");
  return {
    url: "https://gmail.googleapis.com/gmail/v1/users/me/drafts",
    data: { message: { raw: Buffer.from(mime).toString("base64url") } },
  };
}
export async function postDraft(
  request: ReturnType<typeof draftRequest>,
  access: string,
) {
  try {
    const res = await fetch(request.url, {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
      headers: {
        Authorization: "Bearer " + access,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(request.data),
    });
    if ([400, 401, 403, 404, 422, 429].includes(res.status))
      return {
        status:
          res.status === 429
            ? "limited"
            : res.status === 401
              ? "revoked"
              : "failed",
      };
    if (res.ok) {
      const { id } = await res.json();
      if (typeof id === "string" && id) return { status: "saved", id };
    }
  } catch {
    /* A lost response cannot establish whether the draft exists. */
  }
  return { status: "unconfirmed" };
}
