// The file format. Nothing here uses the network.
//   1. a random AES-256 key encrypts the file, its name and padding;
//   2. Shutter's public key encrypts that AES key, so it can be opened only once the reserved time has passed;
//   3. the label, the opening time and the reservation are authenticated: change one and the file no longer opens.
const FORMAT = 'sealed-file/1', BACKUP = 'sealed-file-backup/1', MIN = 65536;
export const MAX_BYTES = 8 * 1024 * 1024;
const text = new TextEncoder();
const hex = (u8) => '0x' + [...u8].map((b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (h) => Uint8Array.from(h.slice(2).match(/../g) ?? [], (x) => parseInt(x, 16));
const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode(...u8.subarray(i, i + 32768)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const random = (n) => crypto.getRandomValues(new Uint8Array(n));
export const sha256 = async (u8) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', u8)));
const keyCheckOf = (key) => sha256(new Uint8Array([...text.encode(FORMAT + ' key check'), ...key]));
const bound = (s) => text.encode(JSON.stringify([s.format, s.label, s.network, s.opensAt, s.identity, s.keyCheck]));

// The sealed size shows only a power of two, so it does not hint at how many digits or rows the file has.
function pack(name, bytes) {
  const head = text.encode(JSON.stringify({ name, size: bytes.length }));
  let size = MIN; while (size < 4 + head.length + bytes.length) size *= 2;
  const out = new Uint8Array(size);
  new DataView(out.buffer).setUint32(0, head.length); out.set(head, 4); out.set(bytes, 4 + head.length);
  return out;
}
function unpack(u8) {
  const n = new DataView(u8.buffer, u8.byteOffset).getUint32(0), { name, size } = JSON.parse(new TextDecoder().decode(u8.subarray(4, 4 + n)));
  return { name, bytes: u8.slice(4 + n, 4 + n + size) };
}

export async function seal(sdk, reservation, { label, name, bytes }) {
  if (bytes.length > MAX_BYTES) throw new Error('the file is larger than 8 MB');
  const key = random(32), iv = random(12), { network, opensAt, identityPrefix, identity, eon, eonKey, registrationTx } = reservation;
  const s = { format: FORMAT, label, network, opensAt, opensAtUtc: new Date(opensAt * 1000).toISOString(), identity, identityPrefix, eon, eonKey, registrationTx, keyCheck: await keyCheckOf(key) };
  s.sealedKey = await sdk.encryptData(hex(key), identity, eonKey, hex(random(32)));
  const k = await crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt']);
  s.iv = hex(iv);
  s.data = b64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: bound(s) }, k, pack(name, bytes))));
  return { sealed: s, backup: { format: BACKUP, note: 'Keep this private until the opening time. It opens the sealed file without Shutter.', identity, opensAtUtc: s.opensAtUtc, key: hex(key) } };
}

/** Open with the key Shutter released ({ shutterKey }) or with the publisher's backup file ({ backup }). */
export async function open(sdk, s, { shutterKey, backup }) {
  if (s.format !== FORMAT) throw new Error('this is not a sealed file');
  let key;
  if (backup) {
    if (backup.format !== BACKUP || backup.identity !== s.identity) throw new Error('this backup key belongs to another sealed file');
    key = unhex(backup.key);
  } else {
    try { key = unhex(await sdk.decrypt(s.sealedKey, shutterKey)); } catch { throw new Error('the released key does not fit this file'); }
  }
  if (await keyCheckOf(key) !== s.keyCheck) throw new Error('the key does not match the one fixed when the file was sealed');
  const k = await crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['decrypt']);
  let plain;
  try { plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unhex(s.iv), additionalData: bound(s) }, k, unb64(s.data))); } catch { throw new Error('the file, its label or its opening time was changed after sealing'); }
  const f = unpack(plain);
  return { ...f, sha256: await sha256(f.bytes) };
}
