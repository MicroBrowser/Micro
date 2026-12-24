// Fixed parameters for this version. No work factors come from the file.
const header = "MICRO-2:";
const limit = 64 * 1024 * 1024;
const encoder = new TextEncoder();
const aad = encoder.encode(header);
export const backupSections = ["tabs","bookmarks","history","tasks","notes","settings","wallpaper","customizations"] as const;
export type BackupSection = typeof backupSections[number];

export const minimumPassword = 12;

async function keyFor(password: string, salt: Uint8Array<ArrayBuffer>) {
  const material = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: 600000 },
    material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"],
  );
}

export async function protectBackup(text: string, password: string) {
  if (Array.from(password.trim()).length < minimumPassword) throw Error("Use at least 12 characters.");
  const bytes = encoder.encode(text);
  if (bytes.length > limit) throw Error("Backup exceeds 64 MB.");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await keyFor(password, salt);
  const sealed = await crypto.subtle.encrypt({name:"AES-GCM", iv, additionalData:aad}, key, bytes);
  const payload = new Uint8Array(28 + sealed.byteLength);
  payload.set(salt);
  payload.set(iv, 16);
  payload.set(new Uint8Array(sealed), 28);
  const parts = [header];
  // Multiple of three so only the final chunk needs base64 padding.
  for (let i = 0; i < payload.length; i += 24576)
    parts.push(btoa(String.fromCharCode(...payload.subarray(i, i + 24576))));
  return parts.join("");
}

export async function unlockBackup(file: File, password: string) {
  if ((await file.slice(0, header.length).text()) !== header)
    throw Error("Choose a password-protected Micro backup.");
  if (!password) throw Error("Enter the backup password.");
  if (file.size > header.length + 4 * Math.ceil((limit + 44) / 3)) throw Error("Backup exceeds 64 MB.");
  try {
    const raw = atob(await file.slice(header.length).text());
    if (raw.length <= 44 || raw.length > limit + 44) throw Error();
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    const key = await keyFor(password, bytes.slice(0, 16));
    const opened = await crypto.subtle.decrypt(
      {name:"AES-GCM", iv:bytes.subarray(16, 28), additionalData:aad}, key, bytes.subarray(28),
    );
    return new TextDecoder("utf-8", {fatal:true}).decode(opened);
  } catch {
    throw Error("Could not unlock this backup. Check the password and file.");
  }
}
