export const homeKeyOrigin = 'https://emberhome.lighting';
export const legacyHomeKeyOrigins = ['https://courier.systems'] as const;
export const homeKeyOrigins = [homeKeyOrigin, ...legacyHomeKeyOrigins] as const;

const tagIdPattern = /^[a-f0-9]{32}$/;
const tagKeyPattern = /^[A-Za-z0-9_-]{43}$/;

export type HomeKey = {
  version: 1;
  tagId: string;
  tagKey: string;
  url: string;
};

export function generateHomeKey(randomValues: (value: Uint8Array) => Uint8Array = secureRandomValues): HomeKey {
  const tagIdBytes = randomValues(new Uint8Array(16));
  const tagKeyBytes = randomValues(new Uint8Array(32));
  if (tagIdBytes.byteLength !== 16 || tagKeyBytes.byteLength !== 32) {
    throw new Error('The secure random generator returned an invalid result.');
  }
  const tagId = [...tagIdBytes].map(value => value.toString(16).padStart(2, '0')).join('');
  const tagKey = base64UrlEncode(tagKeyBytes);
  return parseHomeKey(`${homeKeyOrigin}/ember/t/${tagId}#k=${tagKey}&v=1`);
}

export function parseHomeKey(input: string): HomeKey {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new Error('Home Key is not a valid URL.');
  }
  if (url.protocol !== 'https:' || !homeKeyOrigins.includes(url.origin as typeof homeKeyOrigins[number])) {
    throw new Error('Home Key has an untrusted origin.');
  }
  const match = url.pathname.match(/^\/ember\/t\/([a-f0-9]{32})$/);
  if (!match || !tagIdPattern.test(match[1])) throw new Error('Home Key tag ID is invalid.');
  const values = new URLSearchParams(url.hash.slice(1));
  const keys = values.getAll('k');
  const versions = values.getAll('v');
  if (keys.length !== 1 || !tagKeyPattern.test(keys[0]) || base64UrlDecode(keys[0]).byteLength !== 32) {
    throw new Error('Home Key secret is invalid.');
  }
  if (versions.length !== 1 || versions[0] !== '1') throw new Error('Home Key version is unsupported.');
  return { version: 1, tagId: match[1], tagKey: keys[0], url: url.toString() };
}

function secureRandomValues(value: Uint8Array): Uint8Array {
  return crypto.getRandomValues(value);
}

function base64UrlEncode(value: Uint8Array): string {
  let binary = '';
  for (const byte of value) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(value: string): Uint8Array {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(normalized + '='.repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}
