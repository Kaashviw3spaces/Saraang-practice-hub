import React, { useEffect, useState, useRef } from 'react';
import {
  SafeAreaView,
  StatusBar,
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  Platform,
  Animated,
  Easing,
  LayoutChangeEvent,
  ActivityIndicator,
} from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { useFonts } from 'expo-font';
import { Anton_400Regular } from '@expo-google-fonts/anton';
import { Oswald_600SemiBold, Oswald_700Bold } from '@expo-google-fonts/oswald';
import { SpaceMono_400Regular, SpaceMono_700Bold } from '@expo-google-fonts/space-mono';
import { JetBrainsMono_400Regular, JetBrainsMono_700Bold } from '@expo-google-fonts/jetbrains-mono';
import { api } from './src/api/client';
import { useStore } from './src/store/useStore';
import { NotificationBanner } from './src/components/NotificationBanner';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { BookingWizardScreen } from './src/screens/BookingWizardScreen';
import { BookingsListScreen } from './src/screens/BookingsListScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { AdminScreen } from './src/screens/AdminScreen';
import { AnimatedPressable } from './src/components/AnimatedPressable';
import { LightningSvg } from './src/components/LightningSvg';
import { PunkRansomLogo } from './src/components/PunkRansomLogo';
import { RockTextureOverlay } from './src/components/RockTextureOverlay';
import { ErrorBoundary } from './src/components/ErrorBoundary';
import { ensureRemindersChannel } from './src/utils/localReminders';

// Dynamically inject Google Fonts on Web
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  if (!document.getElementById('google-fonts-punk')) {
    const link = document.createElement('link');
    link.id = 'google-fonts-punk';
    link.rel = 'stylesheet';
    link.href =
      'https://fonts.googleapis.com/css2?family=Anton&family=JetBrains+Mono:wght@400;700;800&family=Oswald:wght@600;700&family=Space+Mono:ital,wght@0,400;0,700;1,700&display=swap';
    document.head.appendChild(link);
  }
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

type Tab = 'dashboard' | 'booking' | 'bookings' | 'profile' | 'admin';

const getTabIndicatorIndex = (tab: Tab): number => {
  if (tab === 'dashboard' || tab === 'booking') return 0;
  if (tab === 'bookings') return 1;
  return 2;
};

function AppContent() {
  const [fontsLoaded, fontError] = useFonts({
    Anton: Anton_400Regular,
    Oswald: Oswald_700Bold,
    Oswald_600SemiBold,
    'Space Mono': SpaceMono_700Bold,
    SpaceMono_400Regular,
    'JetBrains Mono': JetBrainsMono_700Bold,
    JetBrainsMono_400Regular,
  });
  const [activeTab, setActiveTab] = useState<Tab>('dashboard');
  const [barWidth, setBarWidth] = useState(0);
  const {
    currentUser,
    showNotification,
    setWizardStep,
    isAuthenticated,
    isHydratingAuth,
    hydrateSession,
  } = useStore();

  const tabIndicatorAnim = useRef(new Animated.Value(0)).current;
  const screenFade = useRef(new Animated.Value(1)).current;
  const screenSlide = useRef(new Animated.Value(0)).current;

  // Restore saved Google session and ensure Android notification channel exists
  useEffect(() => {
    hydrateSession();
    ensureRemindersChannel();
  }, [hydrateSession]);

  // Handle Google Calendar OAuth ?code=... return on Web (runs after auth hydration)
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    if (isHydratingAuth || !isAuthenticated) return;

    const params = new URLSearchParams(window.location.search);
    if (!params.has('code') && !params.has('error')) return;

    const code = params.get('code');
    const returnedState = params.get('state');
    const oauthErr = params.get('error');
    const savedState = window.sessionStorage.getItem('saraang_cal_oauth_state');
    window.sessionStorage.removeItem('saraang_cal_oauth_state');
    window.history.replaceState(null, '', window.location.pathname + window.location.hash);

    if (oauthErr) {
      showNotification({
        title: 'CALENDAR CANCELLED',
        message: 'Google Calendar permission was not granted.',
        type: 'warning',
      });
      setActiveTab('profile');
      return;
    }

    if (!savedState || returnedState !== savedState) {
      showNotification({
        title: 'SECURITY CHECK FAILED',
        message: 'Calendar state mismatch. Please try connecting again.',
        type: 'warning',
      });
      return;
    }

    if (code) {
      api
        .connectGoogleCalendar(code, window.location.origin)
        .then((res) => {
          showNotification({
            title: 'GOOGLE CALENDAR CONNECTED',
            message: `Synced ${res.synced_existing_bookings} upcoming booking(s). New bookings sync automatically!`,
            type: 'success',
          });
          setActiveTab('profile');
        })
        .catch((err: any) => {
          showNotification({
            title: 'CALENDAR SYNC ERROR',
            message: err.response?.data?.detail || 'Could not finish connecting Google Calendar.',
            type: 'warning',
          });
          setActiveTab('profile');
        });
    }
  }, [isHydratingAuth, isAuthenticated, showNotification]);

  const switchTab = (tab: Tab) => {
    const targetIdx = getTabIndicatorIndex(tab);
    Animated.spring(tabIndicatorAnim, {
      toValue: targetIdx,
      friction: 8,
      tension: 90,
      useNativeDriver: true,
    }).start();

    screenFade.setValue(0.2);
    screenSlide.setValue(8);
    setActiveTab(tab);

    Animated.parallel([
      Animated.timing(screenFade, {
        toValue: 1,
        duration: 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(screenSlide, {
        toValue: 0,
        tension: 110,
        friction: 8,
        useNativeDriver: true,
      }),
    ]).start();
  };

  useEffect(() => {
    const targetIdx = getTabIndicatorIndex(activeTab);
    Animated.spring(tabIndicatorAnim, {
      toValue: targetIdx,
      friction: 8,
      tension: 90,
      useNativeDriver: true,
    }).start();
  }, [activeTab, tabIndicatorAnim]);

  // Register real push token and listeners only after user is signed in
  useEffect(() => {
    if (!isAuthenticated || !currentUser) return;

    async function registerForPushNotificationsAsync() {
      if (Platform.OS === 'web') return;
      if (!Device.isDevice) return;

      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;

      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }

      if (finalStatus !== 'granted') return;

      try {
        const tokenData = await Notifications.getExpoPushTokenAsync();
        await api.registerPushToken(tokenData.data);
      } catch (error) {
        console.warn('Could not register push token:', error);
      }
    }

    registerForPushNotificationsAsync();

    const notificationListener = Notifications.addNotificationReceivedListener((notification) => {
      const title = notification.request.content.title || 'ROOM ALERT';
      const body = notification.request.content.body || '';
      const data: any = notification.request.content.data || {};

      const isSessionOver = data.action === 'session_over' || title.includes('SESSION IS NOW OVER');
      const isExpiryWarning = data.action === 'rebook_or_vacate' || title.includes('REBOOK OR VACATE');

      showNotification({
        title,
        message: body,
        type: isSessionOver ? 'alert' : isExpiryWarning || title.includes('WARNING') || title.includes('ALERT') ? 'warning' : 'info',
        soundLoops: isSessionOver ? 4 : isExpiryWarning ? 3 : undefined,
        actionText: isSessionOver ? 'BOOK NEXT SESSION →' : isExpiryWarning ? 'REBOOK NEXT SLOT →' : undefined,
        onAction:
          isSessionOver || isExpiryWarning
            ? () => {
                setWizardStep(1);
                switchTab('booking');
              }
            : undefined,
      });
    });

    return () => {
      notificationListener.remove();
    };
  }, [isAuthenticated, currentUser?.id, showNotification, setWizardStep]);

  // Poll for 15-min expiry and session-over alerts only while authenticated
  useEffect(() => {
    if (!isAuthenticated || !currentUser) return;

    let isCancelled = false;
    const alertedExpiringBookings = new Set<number>();
    const alertedOverBookings = new Set<number>();

    const checkActiveExpiry = async () => {
      try {
        const res = await api.checkActiveExpiry();
        if (isCancelled) return;

        if (res.has_ended_session && res.booking_id && !alertedOverBookings.has(res.booking_id)) {
          alertedOverBookings.add(res.booking_id);
          showNotification({
            title: res.title || 'SESSION IS NOW OVER // PLEASE VACATE',
            message:
              res.message ||
              'Your rehearsal session has ended. Please pack up and vacate the room for the next band.',
            type: 'alert',
            soundLoops: 4,
            actionText: 'BOOK NEXT SESSION →',
            onAction: () => {
              setWizardStep(1);
              switchTab('booking');
            },
          });
          return;
        }

        if (res.has_expiring_session && res.booking_id && !alertedExpiringBookings.has(res.booking_id)) {
          alertedExpiringBookings.add(res.booking_id);
          showNotification({
            title: res.title || '15 MINS REMAINING // REBOOK OR VACATE',
            message:
              res.message ||
              'Your rehearsal session ends in 15 minutes. Rebook an upcoming slot or prepare to vacate.',
            type: 'warning',
            soundLoops: 3,
            actionText: 'REBOOK NEXT SLOT →',
            onAction: () => {
              setWizardStep(1);
              switchTab('booking');
            },
          });
        }
      } catch {
        // Ignore transient polling failures
      }
    };

    checkActiveExpiry();
    const interval = setInterval(checkActiveExpiry, 20000);
    return () => {
      isCancelled = true;
      clearInterval(interval);
    };
  }, [isAuthenticated, currentUser?.id, showNotification, setWizardStep]);

  if ((!fontsLoaded && !fontError) || isHydratingAuth) {
    return (
      <SafeAreaView style={styles.loadingArea}>
        <StatusBar barStyle="light-content" backgroundColor="#0F0F13" />
        <PunkRansomLogo />
        <ActivityIndicator size="large" color="#B0DA30" style={{ marginTop: 24 }} />
        <Text style={styles.loadingText}>Checking your session...</Text>
      </SafeAreaView>
    );
  }

  if (!isAuthenticated || !currentUser) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar barStyle="light-content" backgroundColor="#0F0F13" />
        <NotificationBanner />
        <LoginScreen
          onLoginSuccess={() => {
            switchTab('dashboard');
          }}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" backgroundColor="#121212" />
      <RockTextureOverlay opacity={0.03} />
      <NotificationBanner />

      <View style={styles.header}>
        <View style={styles.headerTopBar}>
          <PunkRansomLogo />

          <AnimatedPressable
            style={styles.joinBtn}
            onPress={() => switchTab('dashboard')}
            scaleTo={0.96}
            accessibilityRole="button"
            accessibilityLabel="Book a rehearsal slot"
          >
            <View style={styles.joinBtnRow}>
              <LightningSvg color="#121212" size={12} style={{ marginRight: 4 }} />
              <Text style={styles.joinBtnText}>BOOK SLOT</Text>
            </View>
          </AnimatedPressable>
        </View>
      </View>

      <View
        style={styles.tabBar}
        accessibilityRole="tablist"
        onLayout={(e: LayoutChangeEvent) => setBarWidth(e.nativeEvent.layout.width)}
      >
        <TouchableOpacity
          style={styles.tabItem}
          activeOpacity={0.7}
          onPress={() => switchTab('dashboard')}
          accessibilityRole="tab"
          accessibilityLabel="Book slot"
          accessibilityState={{ selected: activeTab === 'dashboard' || activeTab === 'booking' }}
        >
          <Text
            style={[
              styles.tabText,
              (activeTab === 'dashboard' || activeTab === 'booking') && styles.tabTextActive,
            ]}
          >
            BOOK SLOT
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.tabItem}
          activeOpacity={0.7}
          onPress={() => switchTab('bookings')}
          accessibilityRole="tab"
          accessibilityLabel="My passes"
          accessibilityState={{ selected: activeTab === 'bookings' }}
        >
          <Text style={[styles.tabText, activeTab === 'bookings' && styles.tabTextActive]}>
            MY PASSES
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.tabItem}
          activeOpacity={0.7}
          onPress={() => switchTab('profile')}
          accessibilityRole="tab"
          accessibilityLabel="Profile"
          accessibilityState={{ selected: activeTab === 'profile' }}
        >
          <Text style={[styles.tabText, activeTab === 'profile' && styles.tabTextActive]}>
            PROFILE
          </Text>
        </TouchableOpacity>

        {barWidth > 0 && (
          <Animated.View
            style={[
              styles.slidingIndicator,
              {
                width: barWidth / 3,
                transform: [
                  {
                    translateX: tabIndicatorAnim.interpolate({
                      inputRange: [0, 1, 2],
                      outputRange: [0, barWidth / 3, (barWidth * 2) / 3],
                    }),
                  },
                ],
              },
            ]}
          />
        )}
      </View>

      <Animated.View
        style={[
          styles.screenContainer,
          {
            opacity: screenFade,
            transform: [{ translateY: screenSlide }],
          },
        ]}
      >
        {activeTab === 'dashboard' && (
          <DashboardScreen onNavigateToBooking={() => switchTab('booking')} />
        )}
        {activeTab === 'booking' && (
          <BookingWizardScreen onBookingSuccess={() => switchTab('bookings')} />
        )}
        {activeTab === 'bookings' && (
          <BookingsListScreen
            onNavigateToWizard={() => {
              setWizardStep(1);
              switchTab('booking');
            }}
          />
        )}
        {activeTab === 'profile' && (
          <ProfileScreen
            onNavigateToBooking={() => {
              setWizardStep(1);
              switchTab('booking');
            }}
            onNavigateToAdmin={() => switchTab('admin')}
          />
        )}
        {activeTab === 'admin' && (
          <AdminScreen onBack={() => switchTab('profile')} />
        )}
      </Animated.View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#121212',
  },
  loadingArea: {
    flex: 1,
    backgroundColor: '#0F0F13',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    color: '#9E9891',
    marginTop: 12,
    fontSize: 13,
  },
  header: {
    backgroundColor: '#121212',
    borderBottomWidth: 2.5,
    borderBottomColor: '#27272A',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
  },
  headerTopBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  joinBtn: {
    backgroundColor: '#EFECE6',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 0,
    borderWidth: 2,
    borderColor: '#121212',
    shadowColor: '#C93032',
    shadowOffset: { width: 3, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 4,
  },
  joinBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  joinBtnText: {
    color: '#121212',
    fontSize: 11,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    letterSpacing: 1.2,
    fontFamily: Platform.select({
      web: '"Space Mono", "Oswald", monospace',
      default: 'Oswald',
    }),
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#161618',
    borderBottomWidth: 2,
    borderBottomColor: '#27272A',
    position: 'relative',
  },
  tabItem: {
    flex: 1,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabText: {
    color: '#A1A1AA',
    fontSize: 12,
    fontWeight: Platform.select({ web: '800', default: undefined }),
    letterSpacing: 1.2,
    fontFamily: Platform.select({
      web: '"Oswald", "Anton", "Arial Black", sans-serif',
      default: 'Anton',
    }),
  },
  tabTextActive: {
    color: '#EFECE6',
    fontWeight: '900',
  },
  slidingIndicator: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    height: 3.5,
    backgroundColor: '#C93032',
    shadowColor: '#C93032',
    shadowOffset: { width: 0, height: -1 },
    shadowOpacity: 0.9,
    shadowRadius: 4,
  },
  screenContainer: {
    flex: 1,
    backgroundColor: 'transparent',
  },
});
