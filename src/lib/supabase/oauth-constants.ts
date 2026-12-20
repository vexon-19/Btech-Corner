export type OAuthProvider = 'google' | 'github';

export const OAUTH_PROVIDERS: OAuthProvider[] = ['google', 'github'];
export const OAUTH_NEXT_COOKIE = 'bc_oauth_next';

export interface EnabledOAuthProviders {
  google: boolean;
  github: boolean;
  checked: boolean;
}
