/** Inline theme-aware icon set used by the panel. */

import { React, h } from '../runtime'

const ICONS = {
  gamepad: ['M7 8h10a4 4 0 014 4v1a3 3 0 01-5.2 2L14.5 13h-5L8.2 15A3 3 0 013 13v-1a4 4 0 014-4z', 'M8 10v3', 'M6.5 11.5h3', 'M15.5 11h.01', 'M17 12.5h.01'],
  arrowLeft: ['M19 12H5', 'M11 6l-6 6 6 6'],
  arrowRight: ['M5 12h14', 'M13 6l6 6-6 6'],
  check: ['M5 12.5l4.2 4.2L19 7'],
  lock: ['M7 10V7a5 5 0 0110 0v3', 'M6 10h12v10H6z'],
  copy: ['M9 9h10v12H9z', 'M5 15V3h10'],
  refresh: ['M20 11a8 8 0 10-2.3 5.7', 'M20 4v7h-7'],
  sparkles: ['M12 3l1.7 4.3L18 9l-4.3 1.7L12 15l-1.7-4.3L6 9l4.3-1.7z', 'M18.5 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z', 'M5.5 15.5l.5 1.4 1.4.5-1.4.5-.5 1.4-.5-1.4-1.4-.5 1.4-.5z'],
  folder: ['M3 7a2 2 0 012-2h5l2 2h7a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z'],
  plus: ['M12 5v14', 'M5 12h14'],
  minus: ['M5 12h14'],
  x: ['M6 6l12 12', 'M18 6L6 18'],
  users: ['M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2', 'M9 11a4 4 0 100-8 4 4 0 000 8z', 'M22 21v-2a4 4 0 00-3-3.87', 'M16 3.13a4 4 0 010 7.75'],
  alert: ['M12 4l9 16H3z', 'M12 10v4', 'M12 17h.01'],
  book: ['M4 5a2 2 0 012-2h5v18H6a2 2 0 01-2-2z', 'M20 5a2 2 0 00-2-2h-5v18h5a2 2 0 002-2z'],
  list: ['M8 6h13', 'M8 12h13', 'M8 18h13', 'M3 6h.01', 'M3 12h.01', 'M3 18h.01'],
  flag: ['M5 21V4', 'M5 4h11l-2 3 2 3H5'],
  message: ['M4 5h16v11H9l-5 4z'],
  target: ['M12 3v3', 'M12 18v3', 'M3 12h3', 'M18 12h3', 'M12 8a4 4 0 100 8 4 4 0 000-8z'],
  clock: ['M12 3a9 9 0 100 18 9 9 0 000-18z', 'M12 7v5l3 2'],
  play: ['M8 5l11 7-11 7z'],
  chevronDown: ['M6 9l6 6 6-6'],
  chevronRight: ['M9 6l6 6-6 6'],
  edit: ['M4 20h4l11-11-4-4L4 16z', 'M13.5 6.5l4 4'],
  image: ['M4 5h16v14H4z', 'M4 16l5-5 4 4 3-3 4 5', 'M8.5 9h.01'],
  file: ['M6 3h8l4 4v14H6z', 'M14 3v4h4'],
  rotate: ['M4 12a8 8 0 0113.7-5.7', 'M20 4v7h-7', 'M20 12a8 8 0 01-13.7 5.7', 'M4 20v-7h7'],
}

export function Icon({ name, size = 18, className = '' }) {
  const paths = ICONS[name] || ICONS.sparkles
  return h('svg', {
    className: `gw-icon ${className}`.trim(),
    width: size, height: size, viewBox: '0 0 24 24',
    fill: 'none', stroke: 'currentColor', strokeWidth: 1.7,
    strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
  }, paths.map((d, index) => h('path', { key: index, d })))
}

export function SidebarIcon({ size = 18 }) {
  return h('span', { className: 'gw-sidebar-glyph', style: { width: size, height: size, display: 'inline-flex' } },
    h(Icon, { name: 'gamepad', size }))
}
