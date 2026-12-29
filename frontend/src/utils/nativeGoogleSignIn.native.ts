import { Platform } from 'react-native';
import {
  GoogleSignin,
  statusCodes,
} from '@react-native-google-signin/google-signin';

export interface NativeGoogleSignInResult {
  cancelled?: boolean;
  idToken?: string | null;
  error?: string;
}

let isConfigured = false;

export const configureNativeGoogleSignIn = (webClientId?: string, iosClientId?: string) => {
  if (!webClientId && !iosClientId) return;
  try {
    GoogleSignin.configure({
      webClientId: webClientId || undefined,
      iosClientId: iosClientId || undefined,
      offlineAccess: false,
      scopes: ['openid', 'profile', 'email'],
    });
    isConfigured = true;
  } catch (err) {
    console.warn('Failed to configure native Google Sign-In:', err);
  }
};

export const promptNativeGoogleSignIn = async (): Promise<NativeGoogleSignInResult> => {
  if (!isConfigured) {
    configureNativeGoogleSignIn(
      process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
      process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID
    );
  }

  try {
    if (Platform.OS === 'android') {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    }
    const userInfo = await GoogleSignin.signIn();
    let idToken = userInfo.idToken;
    if (!idToken) {
      const tokens = await GoogleSignin.getTokens();
      idToken = tokens.idToken;
    }
    if (!idToken) {
      return { error: 'Google did not return a verification token. Please try again.' };
    }
    return { idToken };
  } catch (err: any) {
    if (err?.code === statusCodes.SIGN_IN_CANCELLED) {
      return { cancelled: true };
    }
    if (err?.code === statusCodes.IN_PROGRESS) {
      return { cancelled: true };
    }
    if (err?.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
      return { error: 'Google Play Services is unavailable or outdated on this device.' };
    }
    const code = err?.code ? ` (code ${err.code})` : '';
    return {
      error: `${err?.message || 'Unable to sign in with Google.'}${code}`,
    };
  }
};

export const signOutNativeGoogle = async (): Promise<void> => {
  try {
    if (GoogleSignin.hasPreviousSignIn()) {
      await GoogleSignin.signOut();
    }
  } catch {
    // Non-blocking cleanup on logout
  }
};
