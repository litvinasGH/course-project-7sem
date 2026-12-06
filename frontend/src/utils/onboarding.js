export function needsOnboarding(user) {
  return Boolean(user && user.onboarding_completed === false);
}
