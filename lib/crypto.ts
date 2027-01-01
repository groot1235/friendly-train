import crypto from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH_BYTES = 12;

function getEncryptionKey(mailbox = false): Buffer {
  const raw = (
    mailbox
      ? process.env.MAILBOX_ENCRYPTION_KEY
      : process.env.SMARTLEAD_ENCRYPTION_KEY
  )?.trim();
  if (mailbox && (!raw || raw === process.env.SMARTLEAD_ENCRYPTION_KEY?.trim()))
    throw Error("Separate mailbox encryption key required");
  if (!raw) {
    throw new Error("SMARTLEAD_ENCRYPTION_KEY is not configured.");
  }

  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, "hex");
  }

  const base64Key = Buffer.from(raw, "base64");
  if (base64Key.length === 32) {
    return base64Key;
  }

  throw new Error(
    "SMARTLEAD_ENCRYPTION_KEY must be a 64-character hex string or a 32-byte base64 string.",
  );
}

export function encryptSecret(plaintext: string, context?: string): string {
  const key = getEncryptionKey(!!context);
  const iv = crypto.randomBytes(IV_LENGTH_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  if (context) cipher.setAAD(Buffer.from(context));
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return `${iv.toString("base64")}:${authTag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptSecret(payload: string, context?: string): string {
  const parts = payload.split(":");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted secret format.");
  }

  const [ivB64, authTagB64, ciphertextB64] = parts;
  const key = getEncryptionKey(!!context);
  const iv = Buffer.from(ivB64, "base64");
  const authTag = Buffer.from(authTagB64, "base64");
  const ciphertext = Buffer.from(ciphertextB64, "base64");

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  if (context) decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);

  return decrypted.toString("utf8");
}

export function maskSecret(last4: string): string {
  const suffix = last4.trim().slice(-4);
  return suffix ? `••••••••${suffix}` : "••••••••";
}
