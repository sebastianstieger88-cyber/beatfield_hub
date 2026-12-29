// Release is restricted to the six reviewed Brüggen plans and one Wix site.
export const automaticImportsReleased = true;
export const controlledTrainMemberReleased = true;
export const trainMemberSite = '80cb1b80-5d9e-4b21-9244-92874f17eec8';
export const trainMemberPlan = '24c56453-a340-4ea7-984c-8486cbbe2700';
export const releasedMemberPlans = Object.freeze([trainMemberPlan,'b410c0cd-6f64-4850-80f3-967a5e6ed846','674b5b40-e525-41c3-93bd-b769810bbdd5']);
export const releasedFlexPlans = Object.freeze(['3dbd8895-e73d-4fe5-a162-a3a2751c00f4','217406ff-be39-43b9-af57-1c9dba59e43e','4f872f53-85c0-4c8c-a492-0343153b0975']);
export function memberPlanAllowed(env,planId) { return env.WIX_SITE_ID!==trainMemberSite || releasedMemberPlans.includes(planId); }
export function permanentPlanAllowed(env,planId) { return env.WIX_SITE_ID!==trainMemberSite || [...releasedMemberPlans,...releasedFlexPlans].includes(planId); }
export function applyReleasePolicy(env) {
 // Preserve the previous emergency switch as a master stop; add separate model stops.
 if(automaticImportsReleased && env.WIX_SITE_ID===trainMemberSite && env.WIX_TRAIN_MEMBER_DISABLED!=='true' && env.WIX_PERMANENT_IMPORTS_DISABLED!=='true')
  return {...env,WIX_ECOM_RECOVERY_ENABLED:env.WIX_ECOM_RECOVERY_DISABLED==='true'?'false':'true',WIX_PERMANENT_PLANS_ENABLED:'true',WIX_MEMBER_PAYMENTS_ENABLED:env.WIX_MEMBER_PAYMENTS_DISABLED==='true'?'false':'true',WIX_FLEX_IMPORTS_ENABLED:env.WIX_FLEX_IMPORTS_DISABLED==='true'?'false':'true'};
 return {...env,WIX_PERMANENT_PLANS_ENABLED:'false',WIX_MEMBER_PAYMENTS_ENABLED:'false',WIX_FLEX_IMPORTS_ENABLED:'false'};
}
