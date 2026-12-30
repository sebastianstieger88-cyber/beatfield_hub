// Pure planning rules. No network, database writes, browser globals or customer fixtures.
import {wixPaidAmount} from './revenue.js';
export const DAYS = Object.freeze(['Montag', 'Mittwoch', 'Samstag']);
export const PACKAGES = Object.freeze({
  '1x TRAIN': {days: 1, sessions: 4, beatOuts: 1, price: 49},
  '2x BEAT': {days: 2, sessions: 8, beatOuts: 2, price: 79},
  '3x REPEAT': {days: 3, sessions: 12, beatOuts: 3, price: 99},
});
export class PlanReview extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
const review = (code, message) => { throw new PlanReview(code, message); };
export function berlinDate(value) {
  if (typeof value !== 'string') return review('PERIOD_MISSING', 'Leistungsbeginn fehlt.');
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date=new Date(value+'T12:00:00Z');
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return review('PERIOD_INVALID', 'Ungültiges Leistungsdatum.');
    return value;
  }
  if (!/(Z|[+-]\d\d:\d\d)$/.test(value) || !Number.isFinite(Date.parse(value))) return review('PERIOD_INVALID', 'Leistungszeitraum braucht eine eindeutige Zeitzone.');
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone: 'Europe/Berlin', year:'numeric', month:'2-digit', day:'2-digit'}).formatToParts(new Date(value));
  return ['year','month','day'].map(key => parts.find(part => part.type === key).value).join('-');
}
export function normalizeDays(answer, packageType) {
  const spec = PACKAGES[packageType];
  if (!spec) return review('PACKAGE_UNKNOWN', 'Unbekanntes Paket.');
  if (spec.days === 3 && answer == null) return [...DAYS];
  const source = Array.isArray(answer) ? answer.join(' & ') : answer;
  if (typeof source !== 'string' || !source.trim()) return review('FORM_MISSING', 'Trainingstage fehlen im Wix-Formular.');
  const text = source.normalize('NFKC').toLowerCase().replace(/\u00a0/g, ' ').replace(/\b\d{1,2}[:.]\d{2}\s*(?:uhr)?\b/g, '').replace(/\buhr\b/g, '');
  const tokens = text.split(/\s*(?:[&+,/;|–—-]|\bund\b|\band\b|\s)\s*/).filter(Boolean);
  const aliases = {montag:'Montag', montags:'Montag', mo:'Montag', mittwoch:'Mittwoch', mittwochs:'Mittwoch', mi:'Mittwoch', samstag:'Samstag', samstags:'Samstag', sa:'Samstag'};
  if (tokens.some(token => !aliases[token])) return review('FORM_AMBIGUOUS', 'Formularantwort enthält unbekannte Trainingstage.');
  const days = DAYS.filter(day => tokens.some(token => aliases[token] === day));
  if (days.length !== spec.days) return review('DAY_COUNT', `Für ${packageType} müssen genau ${spec.days} verschiedene Trainingstage gewählt sein.`);
  return days;
}
export function selectRule(rules, siteId, offerId, date, {includeDraft = false} = {}) {
  const matches = rules.filter(rule => rule.site_id === siteId && rule.offer_id === offerId && (rule.active || includeDraft)
    && rule.valid_from <= date && (!rule.valid_until || date < rule.valid_until));
  if (matches.length > 1) return review('RULE_AMBIGUOUS', 'Mehrere zeitliche Preisplan-Zuordnungen passen.');
  return matches[0] ?? null;
}
export function selectSeason(seasons, locationId, start) {
  const date = berlinDate(start);
  const matches = seasons.filter(season => season.location_id === locationId && season.start_date <= date && date <= season.end_date && !['closed','abgeschlossen'].includes(season.status));
  if (matches.length !== 1) return review('SEASON_AMBIGUOUS', matches.length ? 'Mehrere Seasons passen zum Leistungsbeginn.' : 'Keine Season für Standort und Leistungsbeginn vorhanden.');
  return matches[0];
}
export function orderPeriod(order, rule, periodOverride = null) {
  // Billing dates are intentionally not candidates for service dates. A January 31
  // charge cannot silently mean February 1. Explicit period exceptions are audited.
  const recurring = Boolean(order.pricing?.subscription);
  if (recurring !== (rule.model === 'MEMBER')) return review('MODEL_CONFLICT', 'Wix-Zahlungsmodell und Zuordnung widersprechen sich.');
  if (periodOverride) return {start:berlinDate(periodOverride.start), end:berlinDate(periodOverride.end), source:periodOverride.source??'admin-service-period'};
  const cycle = order.currentCycle;
  const start = rule.model === 'MEMBER' ? cycle?.startedDate ?? order.startDate : order.startDate;
  const end = rule.model === 'MEMBER' ? cycle?.endedDate ?? order.endDate : order.endDate;
  const period = {start:berlinDate(start), end:end ? berlinDate(end) : null, source:cycle?.startedDate ? 'wix-current-cycle' : 'wix-order-start'};
  if (period.end && period.end < period.start) return review('PERIOD_INVALID', 'Leistungsende liegt vor dem Beginn.');
  return period;
}
export function formAnswer(order, rule, submission) {
  if (rule.day_source === 'fixed') return rule.fixed_days;
  if (rule.package_type === '3x REPEAT') return null;
  if (!rule.form_id || !rule.field_key) return review('FORM_CONFIG', 'Formular-ID und stabiler Feldschlüssel sind noch nicht zugeordnet.');
  if (order.formData?.formId !== rule.form_id) return review('FORM_CONFLICT', 'Bestellung gehört nicht zum konfigurierten Formular.');
  const embedded = order.formData?.submissionData?.[rule.field_key];
  if (embedded !== undefined) return embedded;
  if (submission?.id !== order.formData?.submissionId || submission?.formId !== rule.form_id) return review('FORM_MISSING', 'Passende Formulareinreichung fehlt.');
  if (submission.submitter?.memberId && submission.submitter.memberId !== order.buyer?.memberId) return review('FORM_CONFLICT', 'Formular und Käufer stimmen nicht überein.');
  return submission.submissions?.[rule.field_key];
}
export function membershipStatus(order, payment, today) {
  if (order.status === 'ENDED') return 'ended';
  if (order.status === 'CANCELED' && order.cancellation?.effectiveAt!=='NEXT_PAYMENT_DATE') return 'ended';
  if (order.status === 'PAUSED' || order.pausePeriods?.some(p => p.status==='ACTIVE' && p.pauseDate && berlinDate(p.pauseDate) <= today && (!p.resumeDate || today < berlinDate(p.resumeDate)))) return 'paused';
  if (order.autoRenewCanceled||order.cancellation?.effectiveAt==='NEXT_PAYMENT_DATE') return 'cancel_at_end';
  if (payment === 'failed') return 'failed';
  if (payment === 'refunded') return 'review';
  if (payment !== 'paid' && payment !== 'free') return 'pending_payment';
  return berlinDate(order.startDate) > today ? 'scheduled' : 'active';
}
export function paymentProof(order, rule, period, evidence = null) {
  // Recurring order.lastPaymentStatus can refer to an earlier payment. A cycle
  // event or checkout list price is never accepted as a paid renewal.
  if (rule.model === 'MEMBER') {
    if (!evidence || evidence.order_id !== order.id || evidence.period_start !== period.start || !evidence.verified) return {status:order.lastPaymentStatus === 'FAILED' ? 'failed' : 'pending', amount:null};
    if (!['paid','free','failed','refunded','pending'].includes(evidence.status)) return review('PAYMENT_INVALID', 'Zahlungsnachweis benötigt Prüfung.');
    if (['paid','free'].includes(evidence.status) && (!Number.isFinite(evidence.amount) || evidence.amount < 0 || !evidence.reference)) return review('PAYMENT_INVALID', 'Zahlungsbetrag oder Beleg fehlt.');
    return {order_id:order.id,period_start:period.start,status:evidence.status, amount:evidence.amount ?? null, reference:evidence.reference,source:evidence.source,
      event_id:evidence.event_id,cycle_number:evidence.cycle_number,event_time:evidence.event_time,span:evidence.span};
  }
  if(evidence?.verified&&evidence.source==='wix_ecommerce'&&evidence.order_id===order.id&&evidence.period_start===period.start
    &&['paid','refunded'].includes(evidence.status)&&Number.isFinite(evidence.amount)&&evidence.reference)
    return {status:evidence.status==='paid'&&evidence.amount===0?'free':evidence.status,amount:evidence.amount,reference:evidence.reference,source:evidence.source};
  if (order.lastPaymentStatus !== 'PAID' && order.lastPaymentStatus !== 'NOT_APPLICABLE') return {status:order.lastPaymentStatus === 'FAILED' ? 'failed' : 'pending',amount:null};
  const amount = wixPaidAmount(order);
  if (amount === null || amount < 0 || (order.lastPaymentStatus === 'NOT_APPLICABLE' && amount !== 0)) return review('PAYMENT_INVALID', 'Tatsächlich bezahlter Betrag einschließlich Gutschein ist nicht eindeutig.');
  return {status:amount === 0 ? 'free' : 'paid',amount};
}
export function planOrder({order, rule, seasons, courses, submission, contact, evidence, periodOverride, daysOverride, identityOverride, today = berlinDate(new Date().toISOString())}) {
  try {
    if (!rule) return review('RULE_MISSING', 'Keine dauerhafte Preisplan-Zuordnung vorhanden.');
    const identity = identityOverride ?? (order.buyer?.memberId ? `member:${order.buyer.memberId}` : order.buyer?.contactId ? `contact:${order.buyer.contactId}` : null);
    if (!identity) return review('CUSTOMER_MISSING', 'Stabile Wix-Kunden-ID fehlt. Keine Zusammenführung über Namen.');
    if (!contact?.full_name?.trim()) return review('CUSTOMER_MISSING', 'Teilnehmername fehlt.');
    const period = orderPeriod(order, rule, periodOverride);
    if(rule.model==='MEMBER'&&order.endDate){
      const end= /^\d{4}-\d{2}-\d{2}$/.test(order.endDate)?berlinDate(order.endDate):berlinDate(new Date(Date.parse(order.endDate)-1).toISOString());
      if(period.start>end)return review('CONTRACT_END','Leistungsperiode liegt nach dem wirksamen Vertragsende. Zahlung zur Prüfung vormerken.');
    }
    const season = selectSeason(seasons, rule.location_id, period.start);
    if(period.source==='four-week-service-anchor'&&season.start_date!==period.start)return review('SEASON_SHIFT','Season wurde verschoben: Leistungszeitraum ausdrücklich bestätigen, statt die vorherige Season zu verwenden.');
    const days = normalizeDays(daysOverride ?? formAnswer(order, rule, submission), rule.package_type);
    const selected = days.map(day => {
      const matches = courses.filter(c => c.location_id === rule.location_id && c.weekday === day);
      if (matches.length !== 1) return review('COURSE_AMBIGUOUS', `Für ${day} fehlt eine eindeutige Kurszuordnung am Standort.`);
      return matches[0];
    });
    const payment = paymentProof(order, rule, period, evidence);
    const status = membershipStatus(order, payment.status, today);
    const eligible = ['paid','free'].includes(payment.status) && !['ended','paused'].includes(status) && (['ACTIVE','PENDING'].includes(order.status)||(order.status==='CANCELED'&&status==='cancel_at_end'));
    return {status:eligible ? 'confirmed' : ['ended','paused'].includes(status) ? 'canceled' : 'payment_pending',
      membership_status:status, model:rule.model, rule_id:rule.id, identity, order_id:order.id, offer_id:order.planId,
      location_id:rule.location_id, package_type:rule.package_type, days, course_ids:selected.map(c => c.id),
      season_id:season.id, season_name:season.name, period, payment, contact,
      entitlement_key:`${order.id}:${period.start}:${season.id}`, beat_outs:eligible ? PACKAGES[rule.package_type].beatOuts : 0,
      counts_for_level_up:eligible, message:eligible ? 'Vorschau: Teilnahme kann bestätigt werden.' : 'Vorschau: Keine bestätigte Teilnahme; Zahlungs- oder Vertragsstatus prüfen.'};
  } catch (error) {
    if (!(error instanceof PlanReview)) throw error;
    return {status:'review', code:error.code, message:error.message, order_id:order?.id, offer_id:order?.planId};
  }
}
export function nextReservations(membership, seasons) {
  if (membership.model !== 'MEMBER' || !['active','scheduled','renewal_reserved','cancel_at_end'].includes(membership.status)) return [];
  return seasons.filter(s => s.location_id === membership.location_id && s.start_date > membership.period_start && !['closed','abgeschlossen'].includes(s.status)
    && (!membership.effective_end || s.start_date <= membership.effective_end))
    .map(s => ({membership_id:membership.id,season_id:s.id,days:membership.next_days ?? membership.days,status:'reserved',beat_outs:0,counts_for_level_up:false}));
}
export function foldEvent(current, incoming) {
  // Domain state, separate from the event delivery ledger. The same snapshot may
  // be re-evaluated after missing forms or a payment proof have been supplied.
  if (current && Date.parse(current.source_updated_at) > Date.parse(incoming.source_updated_at)) return current;
  if (current?.entitlement_key === incoming.entitlement_key && current.status === 'confirmed' && incoming.status === 'payment_pending') return current;
  return {...current,...incoming};
}
export function capacityColor(free) { return free >= 3 ? 'green' : free > 0 ? 'yellow' : 'red'; }
export function summarizeCapacity(rows, requestedDays = DAYS) {
  return requestedDays.map(day => {
    const sessions = rows.filter(row => row.weekday === day);
    if (!sessions.length) return {day,available:false,free:null,color:'red',message:'Keine Termine konfiguriert'};
    // Minimum of every actual session; a single BEAT-OUT release does not sell a
    // permanent season seat. Include canceled sessions only if explicitly active.
    const free = Math.min(...sessions.map(row => row.free));
    return {day,available:free > 0,free,color:capacityColor(free)};
  });
}
