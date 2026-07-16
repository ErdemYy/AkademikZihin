import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";

const [mode, inputPath, passphrasePath, outputPath] = process.argv.slice(2);
if (!["encrypt", "decrypt"].includes(mode) || !inputPath || !passphrasePath || !outputPath) {
  throw new Error("Usage: node crypto.mjs <encrypt|decrypt> <input> <passphrase-file> <output>");
}

const passphrase = (await readFile(passphrasePath, "utf8")).trim();
if (passphrase.length < 20) throw new Error("BACKUP_PASSPHRASE_TOO_SHORT");

if (mode === "encrypt") {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = scryptSync(passphrase, salt, 32);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const plaintext = await readFile(inputPath);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  await writeFile(
    outputPath,
    Buffer.concat([Buffer.from("AZBK1"), salt, iv, cipher.getAuthTag(), ciphertext]),
    { mode: 0o600 },
  );
} else {
  const encrypted = await readFile(inputPath);
  if (encrypted.subarray(0, 5).toString("utf8") !== "AZBK1")
    throw new Error("BACKUP_FORMAT_INVALID");
  const salt = encrypted.subarray(5, 21);
  const iv = encrypted.subarray(21, 33);
  const tag = encrypted.subarray(33, 49);
  const ciphertext = encrypted.subarray(49);
  const key = scryptSync(passphrase, salt, 32);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  await writeFile(outputPath, Buffer.concat([decipher.update(ciphertext), decipher.final()]), {
    mode: 0o600,
  });
}
