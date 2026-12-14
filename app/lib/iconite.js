// =====================================================================
//  lib/iconite.js – setul de iconițe TECHGUARD (SVG inline, desenate de mână)
//
//  Iconițe liniare, fine: contur de 1,6 px, capete rotunjite, fără umplere.
//  Iau automat culoarea textului din jur (stroke="currentColor"), deci se
//  potrivesc oriunde (meniu, butoane, carduri) și se colorează din CSS.
//
//  Folosire în EJS:   <%- icon('cart') %>   sau   <%- icon('shield', 'ic-lg') %>
// =====================================================================

// Fiecare iconiță = conținutul unui <svg viewBox="0 0 24 24">
const ICONITE = {
  // ---- navigare / cont ----
  grid:     '<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>',
  menu:     '<path d="M4 7h16M4 12h16M4 17h10"/>',
  user:     '<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20.5c.8-4 3.8-6.3 7.5-6.3s6.7 2.3 7.5 6.3"/>',
  users:    '<circle cx="9" cy="8.5" r="3.2"/><path d="M3 20c.6-3.4 3-5.3 6-5.3s5.4 1.9 6 5.3"/><circle cx="17" cy="9" r="2.4"/><path d="M16.2 14.7c2.4.2 4.2 1.8 4.8 4.6"/>',
  logout:   '<path d="M10 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H10M15 8l4 4-4 4M19 12H9.5"/>',
  cart:     '<path d="M3 4h2.2l2.1 10.2a1.5 1.5 0 0 0 1.5 1.2h8.3a1.5 1.5 0 0 0 1.5-1.1L20.5 8H6.1"/><circle cx="9.5" cy="19.5" r="1.2"/><circle cx="17" cy="19.5" r="1.2"/>',
  search:   '<circle cx="11" cy="11" r="6.2"/><path d="M20 20l-4.4-4.4"/>',
  download: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/>',

  // ---- magazin / avantaje ----
  shield:   '<path d="M12 3l7.5 3v5.6c0 4.5-3.1 8.1-7.5 9.4-4.4-1.3-7.5-4.9-7.5-9.4V6z"/><path d="M8.8 12.1l2.3 2.3 4.2-4.6"/>',
  truck:    '<path d="M2.5 6.5h11v9h-11zM13.5 10h4l3 3.2v2.3h-7"/><circle cx="6.5" cy="17.5" r="1.7"/><circle cx="17" cy="17.5" r="1.7"/>',
  return:   '<path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  gamepad:  '<path d="M7.6 7h8.8a4.5 4.5 0 0 1 4.4 5.4l-.9 4.4a2.2 2.2 0 0 1-3.8 1L14.4 16H9.6l-1.7 1.8a2.2 2.2 0 0 1-3.8-1l-.9-4.4A4.5 4.5 0 0 1 7.6 7z"/><path d="M8 10.3v3.2M6.4 11.9h3.2"/><circle cx="15.6" cy="10.8" r=".5"/><circle cx="17.2" cy="12.9" r=".5"/>',
  trend:    '<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>',
  spark:    '<path d="M12 3.5c.6 4.4 2.3 6.1 6.5 6.7-4.2.6-5.9 2.3-6.5 6.7-.6-4.4-2.3-6.1-6.5-6.7 4.2-.6 5.9-2.3 6.5-6.7z"/><path d="M18.5 16.5v3M17 18h3"/>',

  // ---- administrare ----
  cube:     '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>',
  bars:     '<path d="M4 20h16M7 16.5v-4M12 16.5V7.5M17 16.5v-6.5"/>',
  tag:      '<path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1.4 1.4 0 0 1 0 2l-6.5 6.5a1.4 1.4 0 0 1-2 0z"/><circle cx="8" cy="8" r="1.4"/>',
  layers:   '<path d="M12 3.5l8.5 4.6-8.5 4.6-8.5-4.6z"/><path d="M3.5 12.4l8.5 4.6 8.5-4.6M3.5 16.4l8.5 4.6 8.5-4.6"/>',
  receipt:  '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 11.5h6M9 15h3.5"/>',
  wrench:   '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L4 16.8 7.2 20l5.3-5.3a4 4 0 0 0 5.2-5.4l-2.5 2.5-2.3-.6-.6-2.3z"/>',
  report:   '<path d="M6.5 3h7.5l4.5 4.5V21h-12z"/><path d="M14 3v4.5h4.5M9.5 17.5v-3M12.5 17.5v-5M15.5 17.5v-2"/>',
  chip:     '<rect x="7" y="7" width="10" height="10" rx="1.6"/><rect x="10" y="10" width="4" height="4" rx=".6"/><path d="M9.5 3.5V7M14.5 3.5V7M9.5 17v3.5M14.5 17v3.5M3.5 9.5H7M3.5 14.5H7M17 9.5h3.5M17 14.5h3.5"/>',
  chart:    '<path d="M3.5 20.5h17"/><path d="M5 16l4.5-5 3.5 3 6.5-7.5"/><circle cx="19.5" cy="6.5" r="1"/>',
  trophy:   '<path d="M8 4h8v5.5a4 4 0 0 1-8 0z"/><path d="M8 6H5.2a2.8 2.8 0 0 0 3.1 3.9M16 6h2.8a2.8 2.8 0 0 1-3.1 3.9M12 13.5V17M8.5 20.5h7M9.5 17h5v3.5h-5z"/>',

  // ---- dispozitive / servicii (pagina Service) ----
  monitor:    '<rect x="3" y="4" width="18" height="12" rx="1.6"/><path d="M9 20h6M12 16v4"/>',
  laptop:     '<path d="M5 6a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v9H5z"/><path d="M2.8 18.5h18.4"/>',
  headphones: '<path d="M4.5 15v-3a7.5 7.5 0 0 1 15 0v3"/><path d="M4.5 14h3v6h-2a1 1 0 0 1-1-1zM19.5 14h-3v6h2a1 1 0 0 0 1-1z"/>',
  disc:       '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.4"/><path d="M12 6.5a5.5 5.5 0 0 1 5.5 5.5"/>',
  air:        '<path d="M3.5 9h10.5a2.8 2.8 0 1 0-2.8-2.8M3.5 13.5h14.2a2.8 2.8 0 1 1-2.8 2.8M3.5 18h6"/>',
  memory:     '<rect x="3" y="7.5" width="18" height="8" rx="1"/><path d="M6.5 15.5v3M10 15.5v3M14 15.5v3M17.5 15.5v3M7 10.5h2.5M11 10.5h2.5M15 10.5h2.5"/>',
};

function icon(nume, clasa = '') {
  const continut = ICONITE[nume];
  if (!continut) return '';
  return `<svg class="ic${clasa ? ' ' + clasa : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" ` +
         `stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${continut}</svg>`;
}

module.exports = { icon, ICONITE };
