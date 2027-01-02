import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Platform,
  Image,
  ActivityIndicator,
} from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import * as WebBrowser from 'expo-web-browser';
import { useStore } from '../store/useStore';
import { api, API_BASE_URL } from '../api/client';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { RockTextureOverlay } from '../components/RockTextureOverlay';
import { SoundwaveSvg } from '../components/SoundwaveSvg';
import { LightningSvg } from '../components/LightningSvg';
import { ensureRemindersChannel } from '../utils/localReminders';

const INSTRUMENTS = [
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

const FUN_TAGS = [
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

export const CALENDAR_OAUTH_STATE_KEY = 'saraang_cal_oauth_state';
const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events';

const makeRandomState = () => {
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const arr = new Uint8Array(16);
    window.crypto.getRandomValues(arr);
    return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
};

const encodeQuery = (params: Record<string, string>) =>
  Object.entries(params)
    .filter(([, value]) => value.length > 0)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&');

const parseQueryParams = (rawQuery: string): Record<string, string> => {
  const out: Record<string, string> = {};
  const clean = rawQuery.replace(/^\?/, '').split('#')[0];
  if (!clean) return out;
  for (const part of clean.split('&')) {
    if (!part) continue;
    const eqIdx = part.indexOf('=');
    const rawKey = eqIdx >= 0 ? part.slice(0, eqIdx) : part;
    const rawVal = eqIdx >= 0 ? part.slice(eqIdx + 1) : '';
    const key = decodeURIComponent(rawKey.replace(/\+/g, ' '));
    const val = decodeURIComponent(rawVal.replace(/\+/g, ' '));
    out[key] = val;
  }
  return out;
};

interface ProfileScreenProps {
  onNavigateToBooking?: () => void;
  onNavigateToAdmin?: () => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  onNavigateToBooking,
  onNavigateToAdmin,
}) => {
  const { currentUser, setCurrentUser, showNotification, logout } = useStore();
  const [pushTokenStatus, setPushTokenStatus] = useState<string>(
    Platform.OS === 'web'
      ? ''
      : 'Tap below to enable rehearsal alerts on this phone.'
  );
  const [isRegisteringPush, setIsRegisteringPush] = useState(false);

  const [calConnected, setCalConnected] = useState(false);
  const [calConfigured, setCalConfigured] = useState(true);
  const [calEmail, setCalEmail] = useState<string | null>(null);
  const [isCalBusy, setIsCalBusy] = useState(false);

  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showPolicy, setShowPolicy] = useState(false);
  const [policyRules, setPolicyRules] = useState<string[]>([]);
  const [policyPrivacy, setPolicyPrivacy] = useState<string[]>([]);
  const [draftName, setDraftName] = useState(currentUser?.name || '');
  const [draftPhone, setDraftPhone] = useState(currentUser?.phoneNumber || '');
  const [draftInstrument, setDraftInstrument] = useState(currentUser?.primaryInstrument || 'Electric Guitar');
  const [draftTags, setDraftTags] = useState<string[]>(currentUser?.funTags || []);

  useEffect(() => {
    if (!currentUser) return;
    setDraftName(currentUser.name);
    setDraftPhone(currentUser.phoneNumber || '');
    setDraftInstrument(currentUser.primaryInstrument || 'Electric Guitar');
    setDraftTags(currentUser.funTags || []);
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser) return;
    api
      .getCalendarStatus()
      .then((s) => {
        setCalConfigured(s.configured);
        setCalConnected(s.connected);
        setCalEmail(s.calendar_email);
      })
      .catch(() => {});
  }, [currentUser]);

  const handleConnectCalendar = async () => {
    const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '';
    if (!webClientId) {
      showNotification({
        title: 'NOT CONFIGURED',
        message: 'Google Web Client ID is missing.',
        type: 'warning',
      });
      return;
    }

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const state = makeRandomState();
      window.sessionStorage.setItem(CALENDAR_OAUTH_STATE_KEY, state);
      const redirectUri = window.location.origin;
      const query = new URLSearchParams({
        client_id: webClientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: CALENDAR_SCOPE,
        access_type: 'offline',
        prompt: 'consent',
        login_hint: currentUser?.email || '',
        state,
      });
      window.location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${query.toString()}`);
      return;
    }

    // Native iOS / Android: use HTTPS backend callback so Google Web Client ID accepts the redirect
    setIsCalBusy(true);
    try {
      const state = makeRandomState();
      const redirectUri = `${API_BASE_URL.replace(/\/+$/, '')}/api/calendar/callback`;
      const appReturnUrl = 'saarang://calendar-callback';
      const query = encodeQuery({
        client_id: webClientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: CALENDAR_SCOPE,
        access_type: 'offline',
        prompt: 'consent',
        login_hint: currentUser?.email || '',
        state,
      });
      const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${query}`;
      const res = await WebBrowser.openAuthSessionAsync(authUrl, appReturnUrl);

      if (res.type === 'success' && res.url) {
        const qIdx = res.url.indexOf('?');
        const queryStr = qIdx >= 0 ? res.url.slice(qIdx + 1) : '';
        const params = parseQueryParams(queryStr);
        const oauthError = params.error;
        if (oauthError) {
          throw new Error(oauthError === 'access_denied' ? 'Calendar permission was cancelled.' : `Google error: ${oauthError}`);
        }
        const returnedState = params.state;
        if (!returnedState || returnedState !== state) {
          throw new Error('Calendar security check failed (state mismatch). Please try again.');
        }
        const code = params.code;
        if (code) {
          const connected = await api.connectGoogleCalendar(code, redirectUri);
          setCalConnected(true);
          setCalEmail(connected.calendar_email);
          showNotification({
            title: 'GOOGLE CALENDAR CONNECTED',
            message: `Synced ${connected.synced_existing_bookings} upcoming booking(s). Future bookings sync automatically.`,
            type: 'success',
          });
        }
      }
    } catch (err: any) {
      showNotification({
        title: 'CALENDAR ERROR',
        message: err.response?.data?.detail || err.message || 'Could not connect Google Calendar.',
        type: 'alert',
      });
    } finally {
      setIsCalBusy(false);
    }
  };

  const handleDisconnectCalendar = async () => {
    setIsCalBusy(true);
    try {
      await api.disconnectGoogleCalendar();
      setCalConnected(false);
      setCalEmail(null);
      showNotification({
        title: 'CALENDAR DISCONNECTED',
        message: 'Future bookings will no longer sync to Google Calendar.',
        type: 'info',
      });
    } catch (err: any) {
      showNotification({
        title: 'CALENDAR ERROR',
        message: err.response?.data?.detail || 'Could not disconnect Google Calendar.',
        type: 'alert',
      });
    } finally {
      setIsCalBusy(false);
    }
  };

  if (!currentUser) return null;

  const toggleTag = (tag: string) => {
    if (draftTags.includes(tag)) {
      setDraftTags(draftTags.filter((t) => t !== tag));
      return;
    }
    if (draftTags.length >= 4) {
      showNotification({
        title: 'TAG LIMIT',
        message: 'You can select up to 4 tags.',
        type: 'warning',
      });
      return;
    }
    setDraftTags([...draftTags, tag]);
  };

  const handleSaveProfile = async () => {
    if (!draftName.trim() || draftName.trim().length < 2) {
      showNotification({
        title: 'INVALID NAME',
        message: 'Please enter at least 2 characters for your name.',
        type: 'warning',
      });
      return;
    }
    setIsSaving(true);
    try {
      const updated = await api.updateProfile({
        name: draftName.trim(),
        phone_number: draftPhone.trim() || undefined,
        primary_instrument: draftInstrument,
        fun_tags: draftTags,
      });
      setCurrentUser({
        id: updated.id,
        name: updated.name,
        email: updated.email,
        phoneNumber: updated.phone_number,
        primaryInstrument: updated.primary_instrument,
        funTags: updated.fun_tags,
        role: updated.role,
        avatarUrl: updated.avatar_url,
        isRishihoodVerified: updated.is_rishihood_verified,
      });
      setIsEditing(false);
      showNotification({
        title: 'PROFILE SAVED',
        message: 'Your preferences have been updated.',
        type: 'success',
      });
    } catch (err: any) {
      showNotification({
        title: 'SAVE FAILED',
        message: err.response?.data?.detail || 'Could not update profile.',
        type: 'alert',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleRegisterRealPushToken = async () => {
    if (Platform.OS === 'web') {
      showNotification({
        title: 'MOBILE ONLY',
        message: 'Install the Android or iOS app to enable push notifications.',
        type: 'info',
      });
      return;
    }
    if (!Device.isDevice) {
      showNotification({
        title: 'PHYSICAL DEVICE NEEDED',
        message: 'Push notifications require a real Android or iOS phone.',
        type: 'info',
      });
      return;
    }
    setIsRegisteringPush(true);
    try {
      const { status: existing } = await Notifications.getPermissionsAsync();
      let finalStatus = existing;
      if (existing !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }
      if (finalStatus !== 'granted') {
        setPushTokenStatus('Notification permission denied in phone settings.');
        return;
      }
      await ensureRemindersChannel();
      try {
        const tokenData = await Notifications.getExpoPushTokenAsync({
          projectId: '86417dd8-eb3f-4304-845a-fbbf05781eeb',
        });
        await api.registerPushToken(tokenData.data);
        setPushTokenStatus('Push & on-device rehearsal alerts enabled.');
        showNotification({
          title: 'ALERTS ENABLED',
          message: 'You will receive booking confirmations, 15-minute warnings, and session-end alerts on this phone.',
          type: 'success',
        });
      } catch (pushErr: any) {
        // Permission is already granted, so on-device exact-time reminders still work offline
        // even if FCM cloud push credentials aren't attached to this Android build yet.
        console.warn('Expo push token unavailable:', pushErr?.message || pushErr);
        setPushTokenStatus('On-device alerts enabled (15m warning & session-end).');
        showNotification({
          title: 'ON-DEVICE ALERTS ENABLED',
          message: 'Your phone will notify you 15 minutes before and exactly when each booked slot ends.',
          type: 'success',
        });
      }
    } catch (err: any) {
      setPushTokenStatus('Could not enable notifications right now.');
      showNotification({
        title: 'NOTIFICATION ERROR',
        message: err.response?.data?.detail || 'Failed to register notification token.',
        type: 'alert',
      });
    } finally {
      setIsRegisteringPush(false);
    }
  };

  const handleLogout = async () => {
    await logout();
  };

  const handleDevTestExpiry = async () => {
    try {
      await api.simulateExpiryWarning();
    } catch {
      // Dev helper only
    }
    showNotification({
      title: '15 MINS REMAINING // REBOOK OR VACATE',
      message: 'Preview of the 15-minute reminder banner.',
      type: 'warning',
      soundLoops: 3,
      actionText: 'REBOOK NEXT SLOT →',
      onAction: () => onNavigateToBooking?.(),
    });
  };

  const handleTogglePolicy = async () => {
    const next = !showPolicy;
    setShowPolicy(next);
    if (next && policyRules.length === 0) {
      try {
        const data = await api.getPolicy();
        setPolicyRules(data.booking_rules);
        setPolicyPrivacy(
          [
            data.privacy.auth_provider,
            ...(data.privacy.data_collected || []),
            data.privacy.data_sharing,
            data.privacy.account_deletion,
          ].filter(Boolean)
        );
      } catch {
        // Fallback silently to static rules below
      }
    }
  };

  const isPrivileged = currentUser.role === 'admin' || currentUser.role === 'lead';

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.headerBox}>
        <Text style={styles.headerSubtitle}>MEMBER PROFILE</Text>
        <Text style={styles.headerTitle}>ROOM CREDENTIALS</Text>
      </View>

      {/* Member Credential Card */}
      <View style={styles.userCard}>
        <Image
          source={require('../../assets/member_card_bg.jpg')}
          style={styles.cardCollage}
          resizeMode="cover"
        />
        <View style={styles.cardScrim} pointerEvents="none" />
        <RockTextureOverlay pattern="mesh" opacity={0.05} />
        <View style={styles.userCardInner}>

        <View style={styles.passHeaderStamp}>
          <LightningSvg color="#B0DA30" size={12} style={{ marginRight: 6 }} />
          <Text style={styles.passHeaderStampText}>OFFICIAL BAND MEMBER // VERIFIED</Text>
          <LightningSvg color="#B0DA30" size={12} style={{ marginLeft: 6 }} />
        </View>

        <View style={styles.clubBadgeWrap}>
          <Image
            source={
              currentUser.avatarUrl
                ? { uri: currentUser.avatarUrl }
                : require('../../assets/saarang_logo.png')
            }
            style={styles.clubBadgeImage}
            resizeMode="cover"
          />
        </View>
        <Text style={styles.userName}>{currentUser.name}</Text>
        <Text style={styles.userEmail}>{currentUser.email}</Text>
        <Text style={styles.userId}>CREDENTIAL ID: #SRG-{currentUser.id}</Text>

        <View style={styles.profileBadgeRow}>
          <View style={styles.profileInstBadge}>
            <Text style={styles.profileInstText}>
              {currentUser.primaryInstrument || 'Electric Guitar'}
            </Text>
          </View>
          <View style={styles.profileUnivBadge}>
            <Text style={styles.profileUnivText}>RISHIHOOD VERIFIED</Text>
          </View>
        </View>

        {currentUser.funTags && currentUser.funTags.length > 0 && (
          <View style={styles.profileTagsRow}>
            {currentUser.funTags.map((t, idx) => (
              <View key={idx} style={styles.profileTagPill}>
                <Text style={styles.profileTagPillText}>{t}</Text>
              </View>
            ))}
          </View>
        )}

        <View style={styles.credentialSoundwave}>
          <SoundwaveSvg color="#B0DA30" secondaryColor="#DDD7C9" height={22} variant="metallica" />
        </View>
        </View>
      </View>

      {/* Edit Preferences Section */}
      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>PREFERENCES</Text>
          <TouchableOpacity onPress={() => setIsEditing(!isEditing)}>
            <Text style={styles.editToggleText}>{isEditing ? 'Cancel' : 'Edit Profile'}</Text>
          </TouchableOpacity>
        </View>

        {isEditing && (
          <View style={styles.editCard}>
            <Text style={styles.fieldLabel}>Display Name</Text>
            <TextInput
              style={styles.input}
              value={draftName}
              onChangeText={setDraftName}
              placeholder="Your name"
              placeholderTextColor="#71717A"
            />

            <Text style={styles.fieldLabel}>Phone Number (optional)</Text>
            <TextInput
              style={styles.input}
              value={draftPhone}
              onChangeText={setDraftPhone}
              placeholder="+91 ..."
              placeholderTextColor="#71717A"
              keyboardType="phone-pad"
            />

            <Text style={styles.fieldLabel}>Primary Instrument</Text>
            <View style={styles.chipGrid}>
              {INSTRUMENTS.map((inst) => (
                <TouchableOpacity
                  key={inst}
                  style={[styles.chip, draftInstrument === inst && styles.chipSelected]}
                  onPress={() => setDraftInstrument(inst)}
                >
                  <Text style={[styles.chipText, draftInstrument === inst && styles.chipTextSelected]}>
                    {inst}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={[styles.fieldLabel, { marginTop: 12 }]}>
              Persona Tags ({draftTags.length}/4)
            </Text>
            <View style={styles.chipGrid}>
              {FUN_TAGS.map((tag) => {
                const selected = draftTags.includes(tag);
                const handleTogglePolicy = async () => {
    const next = !showPolicy;
    setShowPolicy(next);
    if (next && policyRules.length === 0) {
      try {
        const data = await api.getPolicy();
        setPolicyRules(data.booking_rules);
        setPolicyPrivacy(
          [
            data.privacy.auth_provider,
            ...(data.privacy.data_collected || []),
            data.privacy.data_sharing,
            data.privacy.account_deletion,
          ].filter(Boolean)
        );
      } catch {
        // Fallback silently to static rules below
      }
    }
  };

  const isPrivileged = currentUser.role === 'admin' || currentUser.role === 'lead';

  return (
                  <TouchableOpacity
                    key={tag}
                    style={[styles.chip, selected && styles.tagSelected]}
                    onPress={() => toggleTag(tag)}
                  >
                    <Text style={[styles.chipText, selected && styles.tagTextSelected]}>{tag}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <AnimatedPressable
              style={styles.saveBtn}
              onPress={handleSaveProfile}
              disabled={isSaving}
              scaleTo={0.97}
            >
              {isSaving ? (
                <ActivityIndicator size="small" color="#121212" />
              ) : (
                <Text style={styles.saveBtnText}>SAVE CHANGES</Text>
              )}
            </AnimatedPressable>
          </View>
        )}
      </View>

      {/* Google Calendar Two-Way Auto-Sync */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>GOOGLE CALENDAR AUTO-SYNC</Text>
        <View style={styles.notifyCard}>
          <Text style={styles.notifyStatus}>
            {calConnected
              ? `Synced with ${calEmail || currentUser.email}.`
              : calConfigured
              ? 'Connect once to automatically add booked slots and remove cancelled ones from your Google Calendar.'
              : 'Google Calendar sync is not configured on the server yet.'}
          </Text>
          {calConnected ? (
            <AnimatedPressable
              style={styles.logoutBtn}
              onPress={handleDisconnectCalendar}
              disabled={isCalBusy}
              scaleTo={0.97}
              accessibilityRole="button"
              accessibilityLabel="Disconnect Google Calendar"
              accessibilityState={{ busy: isCalBusy, disabled: isCalBusy }}
            >
              <Text style={styles.logoutBtnText}>
                {isCalBusy ? 'DISCONNECTING...' : 'DISCONNECT GOOGLE CALENDAR'}
              </Text>
            </AnimatedPressable>
          ) : (
            <AnimatedPressable
              style={[styles.registerBtn, !calConfigured && { opacity: 0.5 }]}
              onPress={handleConnectCalendar}
              disabled={isCalBusy || !calConfigured}
              scaleTo={0.97}
              accessibilityRole="button"
              accessibilityLabel="Connect Google Calendar"
              accessibilityState={{ busy: isCalBusy, disabled: isCalBusy || !calConfigured }}
            >
              <Text style={styles.registerBtnText}>
                {isCalBusy ? 'CONNECTING...' : 'CONNECT GOOGLE CALENDAR'}
              </Text>
            </AnimatedPressable>
          )}
        </View>
      </View>

      {/* Real Push Notifications */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>PHONE NOTIFICATIONS</Text>
        <View style={styles.notifyCard}>
          {pushTokenStatus ? <Text style={styles.notifyStatus}>{pushTokenStatus}</Text> : null}
          <AnimatedPressable
            style={styles.registerBtn}
            onPress={handleRegisterRealPushToken}
            disabled={isRegisteringPush}
            scaleTo={0.97}
            accessibilityRole="button"
            accessibilityLabel="Enable rehearsal push alerts"
            accessibilityState={{ busy: isRegisteringPush, disabled: isRegisteringPush }}
          >
            <View style={styles.btnRow}>
              <LightningSvg color="#0D0D10" size={13} style={{ marginRight: 6 }} />
              <Text style={styles.registerBtnText}>
                {isRegisteringPush ? 'ENABLING...' : 'ENABLE REHEARSAL ALERTS'}
              </Text>
            </View>
          </AnimatedPressable>

          {__DEV__ && currentUser.role === 'admin' && (
            <AnimatedPressable style={styles.testBtn} onPress={handleDevTestExpiry} scaleTo={0.97}>
              <Text style={styles.testBtnText}>DEV: PREVIEW 15-MIN ALERT</Text>
            </AnimatedPressable>
          )}
        </View>
      </View>

      {/* Admin / Lead Panel Entry (only visible to leads & admins) */}
      {isPrivileged && onNavigateToAdmin && (
        <View style={styles.section}>
          <AnimatedPressable
            style={styles.adminBtn}
            onPress={onNavigateToAdmin}
            scaleTo={0.97}
            accessibilityRole="button"
            accessibilityLabel={`Open admin panel as ${currentUser.role || 'lead'}`}
          >
            <View style={styles.btnRow}>
              <LightningSvg color="#B0DA30" size={13} style={{ marginRight: 6 }} />
              <Text style={styles.adminBtnText}>
                OPEN ADMIN PANEL ({(currentUser.role || '').toUpperCase()}) →
              </Text>
            </View>
          </AnimatedPressable>
        </View>
      )}

      {/* Sign Out */}
      <View style={styles.section}>
        <AnimatedPressable
          style={styles.logoutBtn}
          onPress={handleLogout}
          scaleTo={0.97}
          accessibilityRole="button"
          accessibilityLabel="Sign out"
        >
          <Text style={styles.logoutBtnText}>SIGN OUT</Text>
        </AnimatedPressable>
      </View>

      {/* Policy & Privacy Card */}
      <View style={styles.policyCard}>
        <TouchableOpacity
          style={styles.sectionHeaderRow}
          onPress={handleTogglePolicy}
          accessibilityRole="button"
          accessibilityLabel="Toggle club rules and privacy summary"
          accessibilityState={{ expanded: showPolicy }}
        >
          <Text style={styles.policyTitle}>CLUB RULES & PRIVACY POLICY</Text>
          <Text style={styles.editToggleText}>{showPolicy ? 'Hide ▲' : 'View ▼'}</Text>
        </TouchableOpacity>
        {(policyRules.length > 0
          ? policyRules
          : [
              'Maximum 3 active reservations per member per day.',
              'Participant count is capped by each session type limit.',
              'Automated scheduling prevents overlapping room bookings.',
            ]
        ).map((item, idx) => (
          <Text key={idx} style={styles.policyItem}>• {item}</Text>
        ))}

        {showPolicy && (
          <View style={styles.privacySection}>
            <Text style={[styles.policyTitle, { marginTop: 10 }]}>PRIVACY SUMMARY</Text>
            {(policyPrivacy.length > 0
              ? policyPrivacy
              : [
                  'Sign-in uses Google OAuth 2.0 for Rishihood University accounts only.',
                ]
            ).map((line, idx) => (
              <Text key={idx} style={styles.policyItem}>• {line}</Text>
            ))}
          </View>
        )}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#121212' },
  content: { padding: 16, paddingBottom: 40 },
  headerBox: {
    marginBottom: 20,
    borderBottomWidth: 2,
    borderBottomColor: '#27272A',
    paddingBottom: 12,
  },
  headerSubtitle: {
    color: '#B0DA30',
    fontSize: 10,
    letterSpacing: 1.5,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    marginBottom: 4,
    fontFamily: Platform.select({ web: '"Space Mono", monospace', default: 'Space Mono' }),
  },
  headerTitle: {
    color: '#EFECE6',
    fontSize: 26,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    letterSpacing: 1.2,
    fontFamily: Platform.select({ web: '"Anton", "Oswald", "Arial Black", sans-serif', default: 'Anton' }),
  },
  userCard: {
    backgroundColor: '#121214',
    borderWidth: 2,
    borderColor: '#DDD7C9',
    borderRadius: 12,
    marginBottom: 24,
    position: 'relative',
    overflow: 'hidden',
  },
  userCardInner: {
    padding: 24,
    alignItems: 'center',
    width: '100%',
    zIndex: 2,
  },
  cardCollage: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
    opacity: 1,
  },
  cardScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(18, 18, 20, 0.25)',
  },
  passHeaderStamp: {
    backgroundColor: '#121214',
    borderWidth: 1,
    borderColor: '#DDD7C9',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 4,
    marginBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
  passHeaderStampText: { color: '#DDD7C9', fontSize: 9, fontWeight: '900', letterSpacing: 1.2 },
  clubBadgeWrap: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#121214',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    borderWidth: 2,
    borderColor: '#DDD7C9',
  },
  clubBadgeImage: { width: '100%', height: '100%' },
  userName: { color: '#DDD7C9', fontSize: 22, fontWeight: '900', letterSpacing: 0.8, marginBottom: 4 },
  userEmail: { color: '#C4BEB2', fontSize: 13, fontWeight: '700', marginBottom: 6 },
  userId: { color: '#B0DA30', fontSize: 11, fontWeight: '900', letterSpacing: 1 },
  profileBadgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 12,
  },
  profileInstBadge: {
    backgroundColor: '#2E0A0E',
    borderWidth: 1,
    borderColor: '#EF4444',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  profileInstText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  profileUnivBadge: {
    backgroundColor: '#16240B',
    borderWidth: 1,
    borderColor: '#B0DA30',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  profileUnivText: { color: '#B0DA30', fontSize: 10, fontWeight: '900', letterSpacing: 0.6 },
  profileTagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
    marginTop: 10,
  },
  profileTagPill: {
    backgroundColor: '#201808',
    borderWidth: 1,
    borderColor: '#F59E0B',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 12,
  },
  profileTagPillText: { color: '#FBBF24', fontSize: 10, fontWeight: '800' },
  credentialSoundwave: {
    width: '80%',
    marginTop: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#261C20',
  },
  section: { marginBottom: 20 },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  sectionTitle: { color: '#D4D4D8', fontSize: 11, fontWeight: '900', letterSpacing: 1.2 },
  editToggleText: { color: '#B0DA30', fontSize: 12, fontWeight: '800' },
  editCard: {
    backgroundColor: '#15151A',
    borderWidth: 1.5,
    borderColor: '#262635',
    borderRadius: 10,
    padding: 16,
  },
  fieldLabel: { color: '#A1A1AA', fontSize: 11, fontWeight: '800', marginBottom: 6 },
  input: {
    backgroundColor: '#0F0F14',
    borderWidth: 1.5,
    borderColor: '#333342',
    borderRadius: 6,
    color: '#F6F2EB',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    marginBottom: 12,
  },
  chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    backgroundColor: '#1E1E28',
    borderWidth: 1,
    borderColor: '#333344',
    borderRadius: 6,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  chipSelected: { backgroundColor: '#350A0E', borderColor: '#EF4444' },
  chipText: { color: '#A1A1AA', fontSize: 11, fontWeight: '700' },
  chipTextSelected: { color: '#FFFFFF' },
  tagSelected: { backgroundColor: '#201808', borderColor: '#F59E0B' },
  tagTextSelected: { color: '#FBBF24' },
  saveBtn: {
    marginTop: 16,
    backgroundColor: '#B0DA30',
    borderRadius: 6,
    paddingVertical: 12,
    alignItems: 'center',
  },
  saveBtnText: { color: '#121212', fontSize: 12, fontWeight: '900', letterSpacing: 1 },
  notifyCard: {
    backgroundColor: '#15151A',
    borderWidth: 1.5,
    borderColor: '#262635',
    borderRadius: 10,
    padding: 16,
    marginTop: 8,
  },
  notifyStatus: { color: '#A1A1AA', fontSize: 12, marginBottom: 12 },
  registerBtn: {
    backgroundColor: '#F6F2EB',
    borderRadius: 6,
    paddingVertical: 12,
    alignItems: 'center',
  },
  btnRow: { flexDirection: 'row', alignItems: 'center' },
  registerBtnText: { color: '#0D0D10', fontSize: 11, fontWeight: '900', letterSpacing: 0.8 },
  testBtn: {
    marginTop: 10,
    backgroundColor: '#201808',
    borderWidth: 1,
    borderColor: '#F59E0B',
    borderRadius: 6,
    paddingVertical: 10,
    alignItems: 'center',
  },
  testBtnText: { color: '#FBBF24', fontSize: 11, fontWeight: '800' },
  logoutBtn: {
    backgroundColor: '#240C10',
    borderWidth: 1.5,
    borderColor: '#7D1D22',
    borderRadius: 8,
    paddingVertical: 13,
    alignItems: 'center',
  },
  logoutBtnText: { color: '#F6F2EB', fontSize: 12, fontWeight: '900', letterSpacing: 1 },
  policyCard: {
    backgroundColor: '#15151A',
    borderWidth: 1.5,
    borderColor: '#262635',
    borderRadius: 10,
    padding: 16,
    marginTop: 4,
  },
  policyTitle: { color: '#EFECE6', fontSize: 11, fontWeight: '900', letterSpacing: 1, marginBottom: 8 },
  policyItem: { color: '#9E9891', fontSize: 12, lineHeight: 19, marginBottom: 3 },
  privacySection: { borderTopWidth: 1, borderTopColor: '#262635', marginTop: 8, paddingTop: 4 },
  adminBtn: {
    backgroundColor: '#16240B',
    borderWidth: 1.5,
    borderColor: '#B0DA30',
    borderRadius: 8,
    paddingVertical: 13,
    alignItems: 'center',
  },
  adminBtnText: { color: '#B0DA30', fontSize: 12, fontWeight: '900', letterSpacing: 1 },
});
