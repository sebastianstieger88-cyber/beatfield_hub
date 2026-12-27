import {createMemberReviewUI} from './member-review-ui.js';
const escape = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const options = rows => rows.map(([value,label])=>`<option value="${escape(value)}">${escape(label)}</option>`).join('');
const labels={confirmed:'BESTÄTIGT',reserved:'VORGEMERKT',payment_pending:'ZAHLUNG AUSSTEHEND',canceled:'GEKÜNDIGT',review:'PRÜFUNG ERFORDERLICH'};
export function createPermanentPlansUI({getState,notify}) {
  const memberReviewUI=createMemberReviewUI({getState,notify});
  const host=document.createElement('details');host.className='booking-optional permanent-plans';
  host.innerHTML=`<summary>Dauerhafte Preispläne & Auslastung · Vorschau</summary><div class="permanent-content"><p role="status" data-permanent-status>Noch nicht geladen.</p><button type="button" class="ghost" data-load>Vorschau laden</button><div data-content></div></div>`;
  document.querySelector('#wixPanel')?.append(host);
  let context=null,busy=false,user=null;
  async function api(body) {
    const response=await fetch('/api/wix-permanent',{method:body?'POST':'GET',headers:{Authorization:`Bearer ${getState().session?.access_token}`,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
    const result=await response.json();if(!response.ok)throw new Error(result.error||'Vorschau nicht erreichbar.');return result;
  }
  async function perform(action) {
    if(busy)return;busy=true;host.querySelectorAll('button').forEach(b=>b.disabled=true);
    try {await action();}catch(error){notify(error.message,true);host.querySelector('[data-permanent-status]').textContent=error.message;}
    finally{busy=false;host.querySelectorAll('button').forEach(b=>b.disabled=false);const processButton=host.querySelector('[data-process]');if(processButton)processButton.disabled=!context?.enabled;}
  }
  async function load() {
    context=await api();
    host.querySelector('[data-permanent-status]').textContent=context.enabled?'Dauerhafte Importe freigegeben. Vorschau schreibt keine Teilnehmer.':'Vorschaumodus: Automatische dauerhafte Importe sind ausgeschaltet.';
    paint();
  }
  function paint() {
    const locationOptions=options(context.locations.map(l=>[l.id,l.name]));
    const seasonOptions=options(context.seasonOptions.map(s=>[s.id,s.name]));
    host.querySelector('[data-content]').innerHTML=`
      <details class="booking-optional"><summary>Standorte, Kapazitäten und Seasons einrichten</summary>
        <form data-location class="permanent-form"><label>Standort<input name="name" required maxlength="120" placeholder="Brüggen"></label><label>Maximale Plätze<input name="capacity" type="number" min="1" max="1000" value="12" required></label><button class="primary">Standort anlegen</button></form>
        <form data-course class="permanent-form"><label>Kurs<select name="courseId">${options(context.courses.map(c=>[c.id,`${c.name} · ${c.weekday}`]))}</select></label><label>Standort<select name="locationId">${locationOptions}</select></label><label>Abweichende Kapazität<input name="capacity" type="number" min="1" max="1000" placeholder="Standortstandard"></label><button class="ghost">Kurs zuordnen</button></form>
        <form data-season class="permanent-form"><label>Season<select name="seasonId">${seasonOptions}</select></label><label>Standort<select name="locationId">${locationOptions}</select></label><button class="ghost">Season zuordnen / Vormerkungen prüfen</button></form>
        <p>Standortzuordnungen werden ausdrücklich gesetzt. Bestehende Kurse werden nicht anhand ihres Namens geraten.</p>
      </details>
      <details class="booking-optional"><summary>Dauerhafte Zuordnung anlegen / bearbeiten</summary>
        <form data-rule class="permanent-form"><input name="ruleId" type="hidden">
          <label>Bezeichnung<input name="label" required maxlength="200" placeholder="TRAIN FLEX · Brüggen"></label>
          <label>Preisplan-ID<input name="offerId" required pattern="[a-fA-F0-9-]{36}"></label>
          <label>Standort<select name="locationId" required>${locationOptions}</select></label>
          <label>Paket<select name="packageType">${options(['1x TRAIN','2x BEAT','3x REPEAT'].map(p=>[p,p]))}</select></label>
          <label>Modell<select name="model"><option>FLEX</option><option>MEMBER</option></select></label>
          <label>Leistungsbeginn ab<input name="validFrom" type="date" required></label><label>Gültig bis (ausschließlich)<input name="validUntil" type="date"></label>
          <label>Trainingstage<select name="daySource"><option value="form">Aus Wix-Formular</option><option value="fixed">Feste Tage</option></select></label>
          <label>Formular-ID<input name="formId" placeholder="Bei TRAIN / BEAT aus Wix"></label><label>Stabiler Feldschlüssel<input name="fieldKey" maxlength="200" placeholder="target des Trainingstag-Felds"></label>
          <label>Feste Tage<input name="fixedDays" placeholder="Montag & Mittwoch"></label>
          <label><span>Aktiv (nur nach Wix-Prüfung)</span><input name="active" type="checkbox"></label>
          <button type="button" class="ghost" data-verify>Wix-Preisplan prüfen</button><button class="primary">Zuordnung speichern</button>
          <pre data-plan-result aria-live="polite"></pre>
        </form>
      </details>
      <details class="booking-optional" open><summary>Dauerhafte Zuordnungen (${context.rules.length})</summary>
        <label>Filtern<input type="search" data-rule-filter placeholder="Name, Paket, Modell oder ID"></label>
        <div class="permanent-table"><table><thead><tr><th>Preisplan</th><th>Paket / Modell</th><th>Leistungsbeginn</th><th>Status</th><th>Aktion</th></tr></thead><tbody data-rules>${ruleRows(context.rules)}</tbody></table></div>
      </details>
      <details class="booking-optional"><summary>Importvorschau / Korrektur / erneut verarbeiten</summary>
        <form data-preview class="permanent-form"><label>Wix-Bestell-ID<input name="id" required pattern="[a-fA-F0-9-]{36}"></label><button class="primary">Vorschau prüfen</button><button type="button" class="ghost" data-process ${context.enabled?'':'disabled'}>Nach Prüfung verarbeiten</button></form>
        <pre data-preview-result aria-live="polite">Noch keine Bestellung geprüft.</pre>
        <form data-correction class="permanent-form"><label>Wix-Bestell-ID<input name="id" required pattern="[a-fA-F0-9-]{36}"></label><label>Erkannter Beginn (correction_key der Vorschau)<input name="wixPeriodStart" type="date" required></label><label>Tatsächlicher Leistungsbeginn<input name="start" type="date" required></label><label>Leistungsende<input name="end" type="date" required></label><label>Paket<select name="packageType">${options(['1x TRAIN','2x BEAT','3x REPEAT'].map(p=>[p,p]))}</select></label><label>Trainingstage (optional)<input name="days" placeholder="Mittwoch & Samstag"></label><label>Prüfvermerk<input name="reason" minlength="5" maxlength="1000" required></label><button class="ghost">Korrektur speichern</button></form>
        <form data-payment class="permanent-form"><label>Wix-Bestell-ID<input name="id" required pattern="[a-fA-F0-9-]{36}"></label><label>Leistungsbeginn<input name="start" type="date" required></label><label>Zahlungsstatus<select name="status"><option value="paid">Bezahlt</option><option value="free">Kostenlos bestätigt</option><option value="failed">Fehlgeschlagen</option><option value="refunded">Erstattet</option></select></label><label>Betrag nach Gutschein<input name="amount" type="number" min="0" step="0.01" required></label><label>Geprüfter Beleg / Transaktionsreferenz<input name="reference" minlength="3" maxlength="500" required></label><button class="ghost">Zahlungsnachweis bestätigen</button></form>
        <p>MEMBER-Zahlungen brauchen einen periodengenauen Nachweis. Das Startsignal eines Zyklus genügt nicht.</p>
      </details>
      <details class="booking-optional"><summary>Prüfliste der dauerhaften Importe (${context.reviews.length}, höchstens 100)</summary><div class="permanent-table"><table><thead><tr><th>Bestellung</th><th>Status</th><th>Season / Tage</th><th>Hinweis</th></tr></thead><tbody>${context.reviews.map(r=>`<tr><td>${escape(r.order_id)}</td><td>${escape(labels[r.status]??r.status)}</td><td>${escape(r.decision.season_name)}<br>${escape(r.decision.days?.join(' + '))}</td><td>${escape(r.decision.message)}<button class="ghost" data-review="${escape(r.order_id)}">Vorschau</button></td></tr>`).join('')}</tbody></table></div></details>
      <details class="booking-optional"><summary>Vorhandene Teilnahme ausdrücklich verknüpfen</summary><form data-link-booking class="permanent-form"><label>Wix-Bestell-ID<input name="id" required pattern="[a-fA-F0-9-]{36}"></label><label>Leistungsbeginn<input name="start" type="date" required></label><label>Bestehende Buchung<select name="bookingId">${options((getState().seasonBookings??[]).map(b=>[b.id,`${b.full_name} · ${b.package_type} · ${(getState().seasons??[]).find(s=>s.id===b.season_id)?.name??''}`]))}</select></label><label><span>Teilnahme einer anderen Person als des Wix-Käufers</span><input type="checkbox" name="beneficiary"></label><label>Prüfvermerk<input name="reason" minlength="5" maxlength="1000" required></label><button class="ghost">Ausgewählte Teilnahme verknüpfen</button></form><p>Season, Paket und Trainingstage werden beim Import nochmals geprüft. Es erfolgt keine Zusammenführung nur anhand eines Namens.</p></details>
      <details class="booking-optional"><summary>MEMBER · Trainingstage ab nächster Season</summary><form data-next-days class="permanent-form"><label>Mitgliedschaft<select name="id">${options((context.memberships??[]).map(m=>[m.id,`${m.full_name} · ${m.package_type} · ${m.status}`]))}</select></label><label>Neue Trainingstage<input name="days" required placeholder="Montag & Samstag"></label><button class="ghost">Zukünftige Vormerkungen ändern</button></form><p>Vor der Änderung die Auslastung der betroffenen Folge-Seasons prüfen. Einmalige Umbuchungen erfolgen weiterhin auf der Kursseite.</p></details>
      <details class="booking-optional"><summary>Auslastung pro Season und Termin</summary><form data-capacity class="permanent-form"><label>Standort<select name="locationId">${locationOptions}</select></label><label>Season<select name="seasonId">${seasonOptions}</select></label><label>Trainingstag<select name="day"><option value="">Alle</option>${options(['Montag','Mittwoch','Samstag'].map(d=>[d,d]))}</select></label><label>Konkreter Termin<input name="date" type="date"></label><button class="primary">Auslastung anzeigen</button></form><div data-capacity-result></div></details>`;
  }
  function ruleRows(rows){return rows.map(r=>`<tr><td>${escape(r.label)}<small>${escape(r.offer_id)}</small></td><td>${escape(r.package_type)}<br>${escape(r.model)}</td><td>${escape(r.valid_from)} – ${escape(r.valid_until||'offen')}</td><td>${r.active?'Aktiv':'Entwurf'} · ${r.verified_at?'Wix geprüft':'Wix ungeprüft'}</td><td><button class="ghost" data-edit="${escape(r.id)}">Bearbeiten</button></td></tr>`).join('');}
  let verifiedPlan=null;
  host.addEventListener('input',event=>{
    if(event.target.matches('[data-rule-filter]')) {const term=event.target.value.toLocaleLowerCase('de');host.querySelector('[data-rules]').innerHTML=ruleRows(context.rules.filter(r=>[r.label,r.offer_id,r.package_type,r.model].some(v=>v.toLocaleLowerCase('de').includes(term))));}
    if(event.target.closest('[data-rule]') && event.target.name==='offerId')verifiedPlan=null;
  });
  host.addEventListener('click',event=>{
    if(event.target.closest('[data-load]'))void perform(load);
    const edit=event.target.closest('[data-edit]');
    if(edit){const r=context.rules.find(r=>r.id===edit.dataset.edit),f=host.querySelector('[data-rule]');f.closest('details').open=true;const values={ruleId:r.id,label:r.label,offerId:r.offer_id,locationId:r.location_id,packageType:r.package_type,model:r.model,validFrom:r.valid_from,validUntil:r.valid_until??'',daySource:r.day_source,formId:r.form_id??'',fieldKey:r.field_key??'',fixedDays:r.fixed_days?.join(' & ')??''};for(const [key,value]of Object.entries(values))f.elements[key].value=value;f.elements.active.checked=r.active;verifiedPlan=null;}
    if(event.target.closest('[data-verify]'))void perform(async()=>{const f=host.querySelector('[data-rule]');verifiedPlan=await api({action:'verify-plan',id:f.elements.offerId.value.trim()});f.querySelector('[data-plan-result]').textContent=JSON.stringify(verifiedPlan,null,2);if(verifiedPlan.formId)f.elements.formId.value=verifiedPlan.formId;});
    if(event.target.closest('[data-process]'))void perform(async()=>{if(!context.enabled)throw new Error('Dauerhafte Importe sind nicht freigegeben.');const id=host.querySelector('[data-preview]').elements.id.value.trim();const result=await api({action:'process',id});host.querySelector('[data-preview-result]').textContent=JSON.stringify(result,null,2);});
    const review=event.target.closest('[data-review]');if(review)void perform(async()=>{const f=host.querySelector('[data-preview]');f.closest('details').open=true;f.elements.id.value=review.dataset.review;host.querySelector('[data-preview-result]').textContent=JSON.stringify(await api({action:'preview',id:review.dataset.review}),null,2);});
  });
  host.addEventListener('submit',event=>{const f=event.target;if(!(f instanceof HTMLFormElement))return;event.preventDefault();const d=Object.fromEntries(new FormData(f));void perform(async()=>{
    const client=getState().supabase;let error;
    if(f.matches('[data-location]'))({error}=await client.from('training_locations').insert({name:d.name.trim(),capacity:Number(d.capacity)}));
    else if(f.matches('[data-course]'))({error}=await client.from('courses').update({location_id:d.locationId,capacity_override:d.capacity?Number(d.capacity):null}).eq('id',d.courseId));
    else if(f.matches('[data-season]'))({error}=await client.from('season_locations').upsert({season_id:d.seasonId,location_id:d.locationId}));
    else if(f.matches('[data-rule]')) {
      const active=f.elements.active.checked;
      if(active && verifiedPlan?.id!==d.offerId.trim())throw new Error('Diesen Preisplan vor der Aktivierung aus Wix abrufen und Paket, Modell, Preis und Formular prüfen.');
      const value={site_id:context.siteId,offer_id:d.offerId.trim(),label:d.label.trim(),location_id:d.locationId,package_type:d.packageType,model:d.model,valid_from:d.validFrom,valid_until:d.validUntil||null,day_source:d.daySource,form_id:d.formId.trim()||null,field_key:d.fieldKey.trim()||null,fixed_days:d.daySource==='fixed'?d.fixedDays.split(/\s*(?:&|,|\+)\s*/).filter(Boolean):null,active,verified_at:verifiedPlan?new Date().toISOString():null,verified_plan:verifiedPlan};
      ({error}=d.ruleId?await client.from('wix_plan_rules').update(value).eq('id',d.ruleId):await client.from('wix_plan_rules').insert(value));
    } else if(f.matches('[data-preview]')){host.querySelector('[data-preview-result]').textContent=JSON.stringify(await api({action:'preview',id:d.id.trim()}),null,2);return;}
    else if(f.matches('[data-link-booking]')){const result=await api({...d,action:'link-booking',beneficiary:f.elements.beneficiary.checked});notify(result.message);return;}
    else if(f.matches('[data-correction],[data-payment],[data-next-days]')){const result=await api({...d,action:f.matches('[data-correction]')?'correction':f.matches('[data-next-days]')?'next-days':'payment'});notify(result.message);return;}
    else if(f.matches('[data-capacity]')){
      const result=await api({action:'capacity',seasonId:d.seasonId,locationId:d.locationId});
      const rows=result.rows.filter(r=>(!d.day||r.weekday===d.day)&&(!d.date||r.session_date===d.date));
      host.querySelector('[data-capacity-result]').innerHTML=`<div class="permanent-summary">${result.summary.days.map(r=>`<p class="capacity-${escape(r.color)}"><strong>${escape(r.day)}</strong> · ${r.free===null?'Keine Termine':`${escape(r.free)} Plätze über die ganze Season frei`}</p>`).join('')}</div><div class="permanent-table"><table><thead><tr><th>Termin</th><th>Belegt / frei</th><th>MEMBER bestätigt / vorgemerkt</th><th>FLEX</th><th>Probe / Drop-in / Firmen</th><th>Manuell / BEAT-OUT frei</th></tr></thead><tbody>${rows.map(r=>`<tr class="capacity-${escape(r.color)}"><td>${escape(r.weekday)} ${escape(r.session_date)}</td><td>${r.configuration_missing?'Kapazität fehlt':`${r.occupied}/${r.capacity} · ${r.free} frei · ${r.percent}%`}</td><td>${r.confirmed_member??0} / ${r.reserved_member??0}</td><td>${r.flex??0}</td><td>${r.trial??0} / ${r.dropin??0} / ${r.corporate??0}</td><td>${r.manual??0} / ${r.beat_out_release??0}</td></tr>`).join('')}</tbody></table></div><p>Verfügbare Pakete: ${result.summary.combinations.filter(c=>c.available).map(c=>`${escape(c.package_type)} (${escape(c.days.join(' + '))})`).join(' · ')||'Kein vollständig freies Season-Paket'}</p>`;return;
    }
    if(error)throw new Error(error.message);notify('Gespeichert.');await load();
  });});
  host.addEventListener('toggle',()=>{if(host.open&&!context)void perform(load);});
  return {render(){memberReviewUI.render();const current=getState().session?.user?.id;if(current!==user){user=current;context=null;verifiedPlan=null;host.open=false;host.querySelector('[data-content]').replaceChildren();host.querySelector('[data-permanent-status]').textContent='Noch nicht geladen.';}}};
}
