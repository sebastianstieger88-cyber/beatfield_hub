// Broad imports stay locked. This release allows only TRAIN MEMBER at one site.
export const automaticImportsReleased = false;
export const controlledTrainMemberReleased = true;
export const trainMemberSite = '80cb1b80-5d9e-4b21-9244-92874f17eec8';
export const trainMemberPlan = '24c56453-a340-4ea7-984c-8486cbbe2700';
export function memberPlanAllowed(env,planId) {
  return env.WIX_SITE_ID !== trainMemberSite || planId === trainMemberPlan;
}
export function applyReleasePolicy(env) {
  if(controlledTrainMemberReleased && env.WIX_SITE_ID===trainMemberSite && env.WIX_TRAIN_MEMBER_DISABLED!=='true')
    return {...env,WIX_PERMANENT_PLANS_ENABLED:'true',WIX_MEMBER_PAYMENTS_ENABLED:'true',WIX_FLEX_IMPORTS_ENABLED:'false'};
  return {...env,WIX_PERMANENT_PLANS_ENABLED:'false',WIX_MEMBER_PAYMENTS_ENABLED:'false',WIX_FLEX_IMPORTS_ENABLED:'false'};
}
