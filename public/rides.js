// How somebody on the move is drawn: their face on two legs, a bicycle, a car or a boat.
// The movement itself is in app.css, so it costs nothing while nobody moves.
import { html, Safe } from './ui.js';

// Every line is drawn twice: a wide one in the paper colour, so it stands out on any map, and the real one.
const two = (d, cls = '') => `<path class="o ${cls}" d="${d}"/><path class="l ${cls}" d="${d}"/>`;
const wheel = (x, y, r) => `<circle class="tyre" cx="${x}" cy="${y}" r="${r}"/><path class="spokes" d="M${x - r + 2} ${y}h${2 * r - 4}M${x} ${y - r + 2}v${2 * r - 4}"/>`;
const leg = (x, n) => `<g class="leg n${n}"><path class="o" d="M${x} 1v12"/><path class="l" d="M${x} 1v12"/><g class="shin">${two(`M${x} 13v9h5`)}</g></g>`;

const WALKER = `<svg class="ride" viewBox="0 0 48 28" aria-hidden="true">${leg(17, 1)}${leg(29, 2)}</svg>`;
const DRAW = {
  walk: WALKER,
  run: WALKER.replace('</svg>', '<path class="wind" d="M1 6h7M-3 13h9M2 20h5"/></svg>'),
  bike: `<svg class="ride" viewBox="0 0 80 40" aria-hidden="true">${wheel(17, 27, 11)}${wheel(63, 27, 11)}
    ${two('M17 27h22L31 9H54L39 27M31 9l-14 18M52 4l11 23M52 4h7M26 7h10')}<g class="crank"><path class="l" d="M39 20v14"/><path class="pedal" d="M36 20h6M36 34h6"/></g></svg>`,
  car: `<svg class="ride" viewBox="0 0 92 40" aria-hidden="true"><g class="puff"><circle cx="3" cy="29" r="3"/><circle cx="3" cy="29" r="3"/></g>
    <g class="body"><path class="o" d="M10 31V19q0-5 5-5h12q3 6 19 6t19-6l12 2q8 2 8 9v6z"/><path class="fill" d="M10 31V19q0-5 5-5h12q3 6 19 6t19-6l12 2q8 2 8 9v6z"/><path class="glass" d="M66 14 58 1"/><circle class="lamp" cx="81" cy="22" r="2.6"/><path class="seam" d="M46 21v9"/></g>${wheel(27, 31, 7.5)}${wheel(69, 31, 7.5)}</svg>`,
  ship: `<svg class="ride" viewBox="0 0 92 40" aria-hidden="true"><g class="body"><path class="mast" d="M80 13V-7"/><path class="flag" d="M80-7l-12 4 12 4z"/><path class="o" d="M4 13h84l-10 18q-1 2-4 2H20q-4 0-6-3z"/><path class="fill" d="M4 13h84l-10 18q-1 2-4 2H20q-4 0-6-3z"/><path class="seam" d="M8 20h76"/></g>
    <path class="sea" d="M-32 33q6-6 12 0t12 0 12 0 12 0 12 0 12 0 12 0 12 0 12 0 12 0 12 0"/></svg>`,
};

export const RIDES = Object.keys(DRAW);
/** A face and what carries it. `west` turns the vehicle round, not the face. */
export const ride = (how, face, west) => html`<span class="rig r-${how}${west ? ' west' : ''}">${face}${new Safe(DRAW[how])}</span>`;
