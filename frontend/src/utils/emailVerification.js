export function needsEmailVerification(user) {
  return Boolean(user?.uses_password) && !user?.email_verified;
}
