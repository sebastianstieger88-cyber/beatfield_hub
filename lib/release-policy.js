// This candidate deliberately ships without the new automatic import paths.
// Activation requires a separate reviewed code release, not just an old host env.
export const automaticImportsReleased = false;
export function applyReleasePolicy(env) {
  return automaticImportsReleased ? {...env} : {
    ...env,
    WIX_PERMANENT_PLANS_ENABLED: 'false',
    WIX_MEMBER_PAYMENTS_ENABLED: 'false',
  };
}
