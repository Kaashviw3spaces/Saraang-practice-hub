import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Platform,
  ActivityIndicator,
} from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import { useStore } from '../store/useStore';
import { api } from '../api/client';
import { playNotificationSound } from '../utils/sound';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { PunkRansomLogo } from '../components/PunkRansomLogo';
import { RockTextureOverlay } from '../components/RockTextureOverlay';

// Required for native OAuth session completion
WebBrowser.maybeCompleteAuthSession();

const AVAILABLE_INSTRUMENTS = [
  'Electric Guitar',
  'Acoustic Drums',
  'Bass Guitar',
  'Keys / Synth',
  'Lead Vocals',
  'Saxophone',
  'Violin / Strings',
  'Tabla',
  'Sound Engineer',
];

const PRESET_FUN_TAGS = [
  'Metal',
  'Rock',
  'Fusion',
  'Indian Classical',
  'Pop',
  'Jazz',
  'Indie',
  'Alt Rock',
  'Blues',
  'Hip-Hop',
];

const OAUTH_STATE_KEY = 'saraang_oauth_state';
const OAUTH_PREFS_KEY = 'saraang_oauth_prefs';

const randomToken = (): string => {
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const bytes = new Uint8Array(24);
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
};

interface LoginScreenProps {
  onLoginSuccess?: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLoginSuccess }) => {
  const { setSession, showNotification } = useStore();

  const [primaryInstrument, setPrimaryInstrument] = useState('Electric Guitar');
  const [selectedTags, setSelectedTags] = useState<string[]>(['Rock']);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showPrefs, setShowPrefs] = useState(false);

  // Use static dot-access process.env.EXPO_PUBLIC_* so Expo Babel inlines them in production APKs
  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || undefined;
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || undefined;
  const androidClientId = process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || undefined;

  const isWeb = Platform.OS === 'web';
  const effectiveNativeClientId =
    Platform.OS === 'ios' ? iosClientId || webClientId : androidClientId || webClientId;
  const isGoogleConfigured = Boolean(isWeb ? webClientId : effectiveNativeClientId);

  // Native iOS/Android OAuth hook — fall back to a placeholder only when unconfigured
  // so expo-auth-session never throws an uncaught invariant error during render.
  const [nativeRequest, nativeResponse, promptNativeAsync] = Google.useIdTokenAuthRequest({
    clientId: webClientId || 'unconfigured',
    webClientId: webClientId || 'unconfigured',
    iosClientId: iosClientId || webClientId || 'unconfigured',
    androidClientId: androidClientId || webClientId || 'unconfigured',
    selectAccount: true,
  });

  const completeBackendLogin = useCallback(
    async (idToken: string, inst: string, tags: string[]) => {
      setIsLoading(true);
      setErrorMessage(null);
      try {
        const res = await api.loginWithGoogle({
          id_token: idToken,
          primary_instrument: inst,
          fun_tags: tags,
        });

        await setSession(res.user, res.access_token, res.refresh_token);
        playNotificationSound('success', 1);
        showNotification({
          title: 'GOOGLE SIGN-IN VERIFIED',
          message: `Welcome to Saraang, ${res.user.name}!`,
          type: 'success',
        });
        onLoginSuccess?.();
      } catch (err: any) {
        const detail = err.response?.data?.detail;
        const msg =
          typeof detail === 'object'
            ? detail.message
            : detail || 'Could not verify your Google account. Check your connection and try again.';
        setErrorMessage(msg);
        playNotificationSound('warning', 1);
      } finally {
        setIsLoading(false);
      }
    },
    [setSession, showNotification, onLoginSuccess]
  );

  // Handle same-tab Google OAuth redirect return on Web (#id_token=... or #error=...)
  useEffect(() => {
    if (!isWeb || typeof window === 'undefined') return;
    const rawHash = window.location.hash;
    if (!rawHash || rawHash.length < 2) return;

    const params = new URLSearchParams(rawHash.slice(1));
    const hasOAuthParams = params.has('id_token') || params.has('error');
    if (!hasOAuthParams) return;

    // Immediately strip token/error fragment from browser URL
    window.history.replaceState(null, '', window.location.pathname + window.location.search);

    const savedState = window.sessionStorage.getItem(OAUTH_STATE_KEY);
    const savedPrefsRaw = window.sessionStorage.getItem(OAUTH_PREFS_KEY);
    window.sessionStorage.removeItem(OAUTH_STATE_KEY);
    window.sessionStorage.removeItem(OAUTH_PREFS_KEY);

    if (params.has('error')) {
      const errCode = params.get('error') || 'access_denied';
      const errDesc = params.get('error_description');
      setErrorMessage(errDesc || `Google Sign-In was cancelled or blocked (${errCode}).`);
      return;
    }

    const returnedState = params.get('state');
    if (savedState && returnedState !== savedState) {
      setErrorMessage('Sign-in security check failed (state mismatch). Please try again.');
      return;
    }

    const idToken = params.get('id_token');
    if (!idToken) {
      setErrorMessage('Google did not return an ID token. Please try again.');
      return;
    }

    let inst = primaryInstrument;
    let tags = selectedTags;
    if (savedPrefsRaw) {
      try {
        const parsed = JSON.parse(savedPrefsRaw);
        if (parsed.primaryInstrument) inst = parsed.primaryInstrument;
        if (Array.isArray(parsed.selectedTags)) tags = parsed.selectedTags;
      } catch {
        // Use defaults
      }
    }

    completeBackendLogin(idToken, inst, tags);
    // Run once on mount when returning from Google redirect
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isWeb]);

  // Handle native iOS/Android OAuth response
  useEffect(() => {
    if (isWeb || !nativeResponse) return;

    if (nativeResponse.type === 'error') {
      setErrorMessage(nativeResponse.error?.message || 'Google sign-in failed. Please try again.');
      return;
    }

    if (nativeResponse.type === 'success') {
      const idToken =
        nativeResponse.authentication?.idToken || nativeResponse.params?.id_token;
      if (!idToken) {
        setErrorMessage('Google did not return a verification token. Please try again.');
        return;
      }
      completeBackendLogin(idToken, primaryInstrument, selectedTags);
    }
  }, [isWeb, nativeResponse, primaryInstrument, selectedTags, completeBackendLogin]);

  const toggleTag = (tag: string) => {
    if (selectedTags.includes(tag)) {
      setSelectedTags(selectedTags.filter((t) => t !== tag));
      return;
    }
    if (selectedTags.length >= 4) {
      showNotification({
        title: 'TAG LIMIT',
        message: 'You can pick up to 4 tags.',
        type: 'warning',
      });
      return;
    }
    setSelectedTags([...selectedTags, tag]);
  };

  const handleGooglePress = async () => {
    setErrorMessage(null);
    if (!isGoogleConfigured) {
      setErrorMessage('Google Sign-In is not configured for this platform yet.');
      return;
    }

    // Web: same-tab redirect avoids popup blockers and embedded webview failures
    if (isWeb && typeof window !== 'undefined' && webClientId) {
      const state = randomToken();
      const nonce = randomToken();
      window.sessionStorage.setItem(OAUTH_STATE_KEY, state);
      window.sessionStorage.setItem(
        OAUTH_PREFS_KEY,
        JSON.stringify({ primaryInstrument, selectedTags })
      );

      const redirectUri = window.location.origin;
      const query = new URLSearchParams({
        client_id: webClientId,
        redirect_uri: redirectUri,
        response_type: 'id_token',
        scope: 'openid email profile',
        nonce,
        state,
        prompt: 'select_account',
      });
      window.location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${query.toString()}`);
      return;
    }

    // Native iOS / Android
    try {
      await promptNativeAsync();
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unable to open Google Sign-In. Please try again.');
    }
  };

  const isButtonDisabled = isLoading || (!isWeb && !nativeRequest);

  return (
    <View style={styles.pageWrapper}>
      <RockTextureOverlay opacity={0.03} />

      <View style={styles.topHeader}>
        <PunkRansomLogo />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={styles.centerContainer}>
          <View style={styles.card}>
            <Text style={styles.badgeText}>RISHIHOOD UNIVERSITY ONLY</Text>
            <Text style={styles.cardTitle}>Sign in</Text>
            <Text style={styles.cardSubtitle}>
              Use your official Google account (@rishihood.edu.in or college subdomain) to book practice rooms.
            </Text>

            {errorMessage && (
              <View style={styles.errorNoticeBox}>
                <Text style={styles.errorNoticeText}>{errorMessage}</Text>
              </View>
            )}

            <AnimatedPressable
              style={[styles.googlePillBtn, isButtonDisabled && styles.btnDisabled]}
              onPress={handleGooglePress}
              disabled={isButtonDisabled}
              scaleTo={0.98}
              accessibilityRole="button"
              accessibilityLabel="Continue with Google"
              accessibilityState={{ busy: isLoading, disabled: isButtonDisabled }}
            >
              <View style={styles.googleBtnContent}>
                {isLoading ? (
                  <ActivityIndicator size="small" color="#121212" style={{ marginRight: 10 }} />
                ) : (
                  <View style={styles.googleIconBadge}>
                    <Text style={styles.googleIconText}>G</Text>
                  </View>
                )}
                <Text style={styles.googlePillBtnText}>
                  {isLoading ? 'Verifying with Google...' : 'Continue with Google'}
                </Text>
              </View>
            </AnimatedPressable>

            <View style={styles.dividerLine} />

            <TouchableOpacity
              style={styles.prefsToggle}
              onPress={() => setShowPrefs(!showPrefs)}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Toggle first-time instrument and tag preferences"
              accessibilityState={{ expanded: showPrefs }}
            >
              <Text style={styles.prefsToggleText}>
                {showPrefs ? 'Hide first-time preferences ▲' : 'New member? Pick instrument & tags ▼'}
              </Text>
            </TouchableOpacity>

            {showPrefs && (
              <View style={styles.prefsBox}>
                <Text style={styles.prefLabel}>Primary Instrument</Text>
                <View style={styles.chipGrid}>
                  {AVAILABLE_INSTRUMENTS.map((inst) => {
                    const selected = primaryInstrument === inst;
                    return (
                      <TouchableOpacity
                        key={inst}
                        style={[styles.chip, selected && styles.chipSelected]}
                        onPress={() => setPrimaryInstrument(inst)}
                      >
                        <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                          {inst}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={[styles.prefLabel, { marginTop: 14 }]}>
                  Persona Tags ({selectedTags.length}/4)
                </Text>
                <View style={styles.chipGrid}>
                  {PRESET_FUN_TAGS.map((tag) => {
                    const selected = selectedTags.includes(tag);
                    return (
                      <TouchableOpacity
                        key={tag}
                        style={[styles.chip, selected && styles.tagChipSelected]}
                        onPress={() => toggleTag(tag)}
                      >
                        <Text style={[styles.chipText, selected && styles.tagChipTextSelected]}>
                          {tag}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            <TouchableOpacity
              style={styles.policyLink}
              accessibilityRole="button"
              accessibilityLabel="Allowed email domains policy"
              onPress={() =>
                showNotification({
                  title: 'CAMPUS SIGN-IN POLICY',
                  message:
                    'Only verified Google accounts ending in @rishihood.edu.in or a Rishihood University subdomain (e.g. @sst.rishihood.edu.in) can access Saraang Practice Hub.',
                  type: 'info',
                })
              }
            >
              <Text style={styles.policyLinkText}>Allowed email domains policy</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.bottomFooter}>
          <Text style={styles.copyrightText}>
            <Text style={{ fontWeight: '800', color: '#B0DA30' }}>Saraang Hub</Text> © 2026
          </Text>
          <Text style={styles.footerLink}>Rishihood University</Text>
          <Text style={styles.footerLink}>Google Verified Auth</Text>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  pageWrapper: {
    flex: 1,
    backgroundColor: '#0F0F13',
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: Platform.OS === 'web' ? 20 : 50,
    paddingBottom: 12,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 28,
  },
  centerContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    width: '100%',
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#16161D',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#262635',
    padding: 32,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 8,
  },
  badgeText: {
    color: '#B0DA30',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.4,
    marginBottom: 8,
    fontFamily: Platform.select({ web: '"Space Mono", monospace', default: 'Space Mono' }),
  },
  cardTitle: {
    color: '#F6F2EB',
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: 0.5,
    marginBottom: 8,
    fontFamily: Platform.select({
      web: '"Anton", "Oswald", "Arial Black", sans-serif',
      default: 'Anton',
    }),
  },
  cardSubtitle: {
    color: '#9E9891',
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 24,
  },
  errorNoticeBox: {
    backgroundColor: '#2E060A',
    borderWidth: 1,
    borderColor: '#EF4444',
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
  },
  errorNoticeText: {
    color: '#FF8A8A',
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 17,
  },
  googlePillBtn: {
    backgroundColor: '#F6F2EB',
    borderRadius: 28,
    paddingVertical: 15,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDisabled: {
    opacity: 0.55,
  },
  googleBtnContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleIconBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E4E4E7',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  googleIconText: {
    color: '#4285F4',
    fontSize: 14,
    fontWeight: '900',
  },
  googlePillBtnText: {
    color: '#121212',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  dividerLine: {
    height: 1,
    backgroundColor: '#262635',
    marginVertical: 22,
  },
  prefsToggle: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  prefsToggleText: {
    color: '#B0DA30',
    fontSize: 12,
    fontWeight: '700',
  },
  prefsBox: {
    marginTop: 14,
    backgroundColor: '#0F0F14',
    borderWidth: 1,
    borderColor: '#262635',
    borderRadius: 8,
    padding: 12,
  },
  prefLabel: {
    color: '#D4D4D8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    backgroundColor: '#1E1E28',
    borderWidth: 1,
    borderColor: '#333344',
    borderRadius: 6,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  chipSelected: {
    backgroundColor: '#350A0E',
    borderColor: '#EF4444',
  },
  chipText: {
    color: '#A1A1AA',
    fontSize: 11,
    fontWeight: '700',
  },
  chipTextSelected: {
    color: '#FFFFFF',
  },
  tagChipSelected: {
    backgroundColor: '#201808',
    borderColor: '#F59E0B',
  },
  tagChipTextSelected: {
    color: '#FBBF24',
  },
  policyLink: {
    marginTop: 18,
    alignItems: 'center',
  },
  policyLinkText: {
    color: '#60A5FA',
    fontSize: 12,
    fontWeight: '700',
  },
  bottomFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: '#1E1E28',
  },
  copyrightText: {
    color: '#71717A',
    fontSize: 11,
  },
  footerLink: {
    color: '#71717A',
    fontSize: 11,
    fontWeight: '600',
  },
});
