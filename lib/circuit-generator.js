// Only library metadata describes an exercise. Variant names/tags are not used
// to infer equipment, difficulty or movement patterns for the base exercise.
export const CIRCUIT_FOCUS = ['Core', 'Push', 'Pull', 'Plyo', 'Hinge', 'Conditioning', 'Squat'];
const normalize = value => String(value || '').trim().toLocaleLowerCase('de');
const values = value => (Array.isArray(value) ? value : String(value || '').split(/[,;|]/)).map(v => String(v).trim()).filter(Boolean);
export function exerciseEquipment(exercise) {
  return values(exercise.equipment_items?.length ? exercise.equipment_items : exercise.equipment);
}
export function circuitEquipment(exercises) {
  return [...new Set(exercises.filter(e => !e.notion_archived).flatMap(exerciseEquipment))].sort((a,b) => a.localeCompare(b, 'de'));
}
export function exerciseFocus(exercise) {
  const patterns = values([exercise.movement_family, ...values(exercise.movement_patterns), exercise.focus].filter(Boolean).join(','));
  const aliases = {core:['core','rumpfstabilität','rumpfflexion'],push:['push','press','drücken'],pull:['pull','row','ziehen'],hinge:['hinge','hüftstreckung'],squat:['squat','squad','kniebeugen'],plyo:['plyo','plyometrisch','plyometrie'],conditioning:['conditioning','locomotion','ausdauer']};
  const groups = CIRCUIT_FOCUS.filter(group => patterns.some(p => aliases[normalize(group)].includes(normalize(p))));
  // Explicit jump names can identify plyometrics when legacy focus omits it.
  if (/\bjumps?\b/i.test(exercise.title || '') && !groups.includes('Plyo')) groups.push('Plyo');
  return groups;
}
export function generateCircuit(exercises, { equipment, level = 'all', previousIds = [], random = Math.random } = {}) {
  const available = equipment === undefined ? null : new Set(equipment.map(normalize));
  const levels = { beginner:['leicht','einfach','mittel','easy','medium'], experienced:['mittel','schwer','medium','hard'] };
  const candidates = exercises.filter(e => e.id && !e.notion_archived && exerciseEquipment(e).length
    && (!available || exerciseEquipment(e).every(item => available.has(normalize(item))))
    && (level === 'all' || (levels[level] || []).includes(normalize(e.difficulty))));
  const pools = CIRCUIT_FOCUS.map(group => candidates.filter(e => exerciseFocus(e).includes(group))
    .map(e => ({exercise:e, rank:(previousIds.includes(e.id) ? 2 : 0) + random()}))
    .sort((a,b) => a.rank-b.rank).map(entry => entry.exercise));
  const missing = CIRCUIT_FOCUS.filter((_,index) => !pools[index].length);
  if (missing.length) return {error:`Keine passenden Übungen für ${missing.join(', ')}. Bitte Equipment oder Filter erweitern.`, stations:[]};
  // Solve the most constrained slots first; a greedy draw can consume the only
  // eligible exercise for a later group even when a full circuit is possible.
  const order = pools.map((pool,index) => index).sort((a,b) => pools[a].length-pools[b].length);
  const selected = [], used = new Set();
  function assign(depth) {
    if (depth === order.length) return true;
    const slot = order[depth];
    for (const exercise of pools[slot]) {
      if (used.has(exercise.id)) continue;
      used.add(exercise.id); selected[slot] = exercise;
      if (assign(depth+1)) return true;
      used.delete(exercise.id);
    }
    return false;
  }
  if (!assign(0)) return {error:'Für diese Filter fehlen sieben unterschiedliche Übungen mit passender Fokusverteilung. Bitte mehr Equipment auswählen.',stations:[]};
  return {stations:selected.map((exercise,index) => ({focus:CIRCUIT_FOCUS[index], exercise}))};
}
