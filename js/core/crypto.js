// Verschlüsselung mit der eingebauten Web Crypto API des Browsers (keine fremde Bibliothek).
//
// Aufbau:
//  - Ein zufälliger Datenschlüssel (AES-GCM, 256 Bit) verschlüsselt jeden einzelnen Datensatz.
//  - Dieser Datenschlüssel wird selbst verschlüsselt („eingewickelt“) mit einem Schlüssel,
//    der aus dem Passwort abgeleitet wird (PBKDF2, SHA-256, viele Durchläufe).
//  - Gespeichert werden nur: Salz, eingewickelter Datenschlüssel und die verschlüsselten Datensätze.
//    Das Passwort selbst wird nirgends gespeichert.
// Vorteil: Passwortwechsel und später Face ID wickeln nur den Datenschlüssel neu ein,
// die Daten selbst müssen dafür nicht neu verschlüsselt werden.

const enc = new TextEncoder();
const dec = new TextDecoder();
export const ITERATIONS = 600_000;

export const rand = (n) => crypto.getRandomValues(new Uint8Array(n));

export async function passwordKey(password, salt, iterations = ITERATIONS) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['wrapKey', 'unwrapKey']
  );
}

export const newDataKey = () =>
  crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);

export async function wrapKey(dataKey, wrappingKey) {
  const iv = rand(12);
  const w = await crypto.subtle.wrapKey('raw', dataKey, wrappingKey, { name: 'AES-GCM', iv });
  return { iv, w: new Uint8Array(w) };
}

/** Wirft einen Fehler, wenn der Schlüssel (also das Passwort) falsch ist. */
export function unwrapKey({ iv, w }, wrappingKey) {
  return crypto.subtle.unwrapKey('raw', w, wrappingKey, { name: 'AES-GCM', iv },
    { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}

export async function encryptJSON(value, key, aad) {
  const iv = rand(12);
  const params = { name: 'AES-GCM', iv, ...(aad ? { additionalData: enc.encode(aad) } : {}) };
  const ct = await crypto.subtle.encrypt(params, key, enc.encode(JSON.stringify(value)));
  return { iv, ct: new Uint8Array(ct) };
}

/** aad bindet den Inhalt an seinen Speicherplatz: ein vertauschter Datensatz lässt sich nicht entschlüsseln. */
export async function decryptJSON({ iv, ct }, key, aad) {
  const params = { name: 'AES-GCM', iv, ...(aad ? { additionalData: enc.encode(aad) } : {}) };
  return JSON.parse(dec.decode(await crypto.subtle.decrypt(params, key, ct)));
}
