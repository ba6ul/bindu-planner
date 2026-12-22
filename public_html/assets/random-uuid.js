// crypto.randomUUID() exists only on secure pages (https, or localhost). Opened over plain http on a LAN or
// Tailscale address it is undefined, and every "add" that makes an id (a missed focus session, a card, a todo)
// throws and does nothing. crypto.getRandomValues() works everywhere, so build the same version 4 UUID from it.
// Loaded first on every page, before anything that makes ids.
if (window.crypto && typeof window.crypto.randomUUID !== 'function' && typeof window.crypto.getRandomValues === 'function') {
  window.crypto.randomUUID = function randomUUID() {
    const bytes = window.crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
    bytes[8] = (bytes[8] & 0x3f) | 0x80; // RFC 4122 variant
    const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  };
}
