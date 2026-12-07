// Entsperren mit Face ID / Touch ID über einen Passkey (WebAuthn mit der Erweiterung „PRF“).
//
// So funktioniert es:
//  - Beim Einrichten legt das Gerät einen Passkey an (Apple: im iCloud-Schlüsselbund).
//  - Bei jedem Entsperren prüft das Gerät Gesicht oder Finger und liefert dann für unser festes
//    Salz immer dasselbe Geheimnis zurück. Daraus wird ein Schlüssel abgeleitet (HKDF).
//  - Mit diesem Schlüssel wird – wie beim Passwort – nur der Datenschlüssel eingewickelt.
// Gesicht und Finger verlassen nie das Gerät, die App bekommt nur das abgeleitete Geheimnis.

import { rand } from './crypto.js';

const enc = new TextEncoder();
const RP_NAME = 'klassenblick';

export async function available() {
  try {
    return !!(window.PublicKeyCredential && window.isSecureContext
      && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch { return false; }
}

async function keyFromPrf(secret) {
  const base = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode('klassenblick-entsperren-v1') },
    base, { name: 'AES-GCM', length: 256 }, false, ['wrapKey', 'unwrapKey']);
}

const firstResult = (cred) => {
  const r = cred?.getClientExtensionResults?.().prf?.results?.first;
  return r ? new Uint8Array(r) : null;
};

/** Fragt Gesicht/Finger ab und gibt den Wickel-Schlüssel zurück. */
export async function getKey(credId, prfSalt) {
  let cred;
  try {
    cred = await navigator.credentials.get({ publicKey: {
      challenge: rand(32), timeout: 60000, userVerification: 'required',
      allowCredentials: [{ type: 'public-key', id: credId }],
      extensions: { prf: { eval: { first: prfSalt } } }
    } });
  } catch (e) { throw new Error(e?.name === 'NotAllowedError' ? 'abgebrochen' : 'fehler'); }
  const secret = firstResult(cred);
  if (!secret || secret.length < 32) throw new Error('kein-prf');
  return keyFromPrf(secret);
}

/** Legt einen neuen Passkey an. Gibt Kennung, Salz und Wickel-Schlüssel zurück. */
export async function create() {
  const prfSalt = rand(32);
  let cred;
  try {
    cred = await navigator.credentials.create({ publicKey: {
      rp: { name: RP_NAME },
      user: { id: rand(16), name: 'klassenblick', displayName: 'klassenblick auf diesem Gerät' },
      challenge: rand(32), timeout: 60000,
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', userVerification: 'required' },
      extensions: { prf: { eval: { first: prfSalt } } }
    } });
  } catch (e) { throw new Error(e?.name === 'NotAllowedError' ? 'abgebrochen' : 'fehler'); }
  const ext = cred.getClientExtensionResults?.().prf;
  if (ext && ext.enabled === false) throw new Error('kein-prf');
  const credId = new Uint8Array(cred.rawId);
  // Manche Geräte liefern das Geheimnis schon beim Anlegen, Safari erst beim ersten Abfragen.
  const secret = firstResult(cred);
  const wrapKey = secret && secret.length >= 32 ? await keyFromPrf(secret) : await getKey(credId, prfSalt);
  return { credId, prfSalt, wrapKey };
}
