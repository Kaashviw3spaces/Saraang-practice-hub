// Web/fallback stub — Metro automatically loads nativeGoogleSignIn.native.ts on Android & iOS.

export interface NativeGoogleSignInResult {
  cancelled?: boolean;
  idToken?: string | null;
  error?: string;
}

export const configureNativeGoogleSignIn = (_webClientId?: string, _iosClientId?: string) => {
  // No-op on web (web uses same-tab OAuth redirect in LoginScreen)
};

export const promptNativeGoogleSignIn = async (): Promise<NativeGoogleSignInResult> => {
  return { error: 'Native Google Sign-In is only available on Android and iOS.' };
};

export const signOutNativeGoogle = async (): Promise<void> => {
  // No-op on web
};
