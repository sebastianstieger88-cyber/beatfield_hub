const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

export function renderEventOverview(courses,getSnapshot,formatDate){
 const events=courses.filter(course=>course.special_date).sort((a,b)=>a.special_date.localeCompare(b.special_date)||String(a.name).localeCompare(String(b.name),'de'));
 if(!events.length)return '<div class="empty-state"><h3>Noch keine Events</h3><p>Hier erscheinen deine Eventtermine mit ihren Teilnehmerlisten.</p></div>';
 return events.map(course=>{
  const snapshot=getSnapshot(course),participants=[...snapshot.participants].sort((a,b)=>String(a.full_name).localeCompare(String(b.full_name),'de'));
  return `<article class="event-card"><header><p class="eyebrow">${escape(formatDate(course.special_date))}${course.time?` · ${escape(course.time.slice(0,5))} Uhr`:''}</p><h3>${escape(course.name)}</h3><p>${escape(course.location||'Ort noch nicht eingetragen')}</p></header>
   <div class="event-summary"><strong>${participants.length} Teilnehmende</strong><span>${snapshot.presentCount} anwesend · ${snapshot.openCount} offen</span></div>
   <details class="event-roster"><summary>Teilnehmende anzeigen (${participants.length})</summary>${participants.length?`<ul>${participants.map(p=>`<li>${escape(p.full_name)}</li>`).join('')}</ul>`:'<p>Noch keine Anmeldungen für diesen Termin.</p>'}</details>
   <button type="button" class="primary" data-event-course="${escape(course.id)}">Teilnehmerliste öffnen</button></article>`;
 }).join('');
}
