export const AUTH_SESSION_UPDATED_EVENT = 'bc-auth-updated';

/**
 * Notifies navbar and client session consumers to re-fetch /api/auth/me immediately
 * after login, logout, onboarding, or profile avatar/name edits.
 */
export function notifyAuthSessionUpdated() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(AUTH_SESSION_UPDATED_EVENT));
}
