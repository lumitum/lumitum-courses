// Paid episodes are encrypted with one licence key. The key never leaves the browser.

// The buy buttons of every page. While CHECKOUT is empty they say "Not on sale yet".
export const CHECKOUT = ''; // address of the checkout page
export const PRICE = ''; // for example '49 €'

// A sealed word that tells whether a key is right. Written by tools/seal.mjs.
export const CHECK = 'Voa5mUcE8cTToKVwv4N6cNpFDJzkNHq/LLC8UCWUvxs2/pE=';

const normalize = (text) => text.toUpperCase().replace(/[^A-Z0-9]/g, '');
const unb64 = (s) => Uint8Array.from(atob(s.replace(/\s/g, '')), (c) => c.charCodeAt(0));

// Resolves to the text, or throws when the key is wrong.
export async function open(licence, sealed) {
  const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`lumitum:${normalize(licence)}`));
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  const bytes = unb64(sealed);
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, key, bytes.slice(12)));
}
