// Messages from the users to the owner of the app: "report a mistake" and "contact us".
// WHERE THEY GO: the owner's WhatsApp number (international, digits only: 972 and the number without its first 0) and/or
// e-mail address. While both are empty, the message opens in the phone's share list and the user chooses whom to send
// it to (as before).
export const CONTACT = { whatsapp: '972528669091', email: '' };

export const channels = () => [CONTACT.whatsapp && 'whatsapp', CONTACT.email && 'email'].filter(Boolean);

// A message with the details that help to answer it (no personal details: only the app version and the kind of phone).
export function details() {
  const ua = navigator.userAgent, phone = /iPhone|iPad/.test(ua) ? 'אייפון' : /Android/.test(ua) ? 'אנדרואיד' : 'מחשב';
  const app = matchMedia('(display-mode: standalone)').matches ? 'מותקנת' : 'בדפדפן';
  return `גרסה: ${__VERSION__} · ${phone} · ${app}`;
}

export async function sendToUs(text, subject = 'ובואי תימן', via = channels()[0]) {
  if (via === 'whatsapp') { open(`https://wa.me/${CONTACT.whatsapp}?text=${encodeURIComponent(text)}`, '_blank', 'noopener'); return; }
  if (via === 'email') { location.href = `mailto:${CONTACT.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`; return; }
  if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
  open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
}
