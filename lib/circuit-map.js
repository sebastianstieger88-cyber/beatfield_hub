import { CIRCUIT_FOCUS, exerciseFocus, exerciseEquipment } from './circuit-generator.js';
const escape = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');

export function renderCircuitMap(selection) {
  if (selection.template !== 'circuit') return '';
  const stations = selection.groupedStations.map((group,index) => {
    const exercise = group.items[0];
    const groups = exercise ? exerciseFocus(exercise) : [];
    const focus = groups.includes(CIRCUIT_FOCUS[index]) ? CIRCUIT_FOCUS[index] : groups[0] || 'Station';
    const angle = index * 2 * Math.PI / 7 - Math.PI / 2;
    const x = (50 + 36 * Math.cos(angle)).toFixed(3);
    const y = (50 + 36 * Math.sin(angle)).toFixed(3);
    const content = `<span class="circuit-map-number">${String(group.station).padStart(2,'0')}</span><span class="circuit-map-focus">${escape(exercise ? focus : 'Noch frei')}</span><strong>${escape(exercise?.title || 'Übung auswählen')}</strong><span class="circuit-map-equipment">${escape(exercise ? exerciseEquipment(exercise).join(' · ') || 'Equipment nicht hinterlegt' : 'Im Builder belegen')}</span>`;
    return `<li style="--station-x:${x}%;--station-y:${y}%" class="circuit-map-node${exercise ? '' : ' is-empty'}">${exercise ? `<button type="button" class="circuit-map-station" data-workout-exercise-detail="${escape(exercise.id)}" aria-label="Station ${group.station}: ${escape(exercise.title)} – Details öffnen">${content}</button>` : `<div class="circuit-map-station">${content}</div>`}</li>`;
  }).join('');
  return `<section class="circuit-map-section" aria-label="Grafische Zirkelübersicht"><div class="circuit-map-heading"><p class="eyebrow">Dein Zirkel</p><h4>7 Stationen · im Uhrzeigersinn</h4><p>Tippe auf eine belegte Station für die Übungsdetails.</p></div><p class="circuit-map-mobile-hint">Die Grafik kannst du seitlich verschieben. Darunter findest du alle Stationen als Liste.</p><div class="circuit-map-scroll" tabindex="0" role="region" aria-label="Zirkelgrafik, horizontal verschiebbar"><div class="circuit-map"><svg viewBox="0 0 640 640" aria-hidden="true"><circle cx="320" cy="320" r="230.4" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="5 8"/></svg><div class="circuit-map-center" aria-hidden="true"><span>∞</span><strong>BEATFIELD</strong><small>TRAIN. BEAT. REPEAT.</small></div><ol>${stations}</ol></div></div></section>`;
}
