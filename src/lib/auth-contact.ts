export type AuthContactIdentity = {
  email?: string | null;
  app_metadata?: Record<string, unknown> | null;
};

export function isYapperOnlyAccount(user: AuthContactIdentity) {
  return user.app_metadata?.snoozer_yapper_only === true;
}

export function accountContactEmail(user: AuthContactIdentity) {
  return isYapperOnlyAccount(user) ? null : user.email ?? null;
}
