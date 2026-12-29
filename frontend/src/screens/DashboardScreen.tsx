import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  Animated,
  Easing,
} from 'react-native';
import { api, LiveSession } from '../api/client';
import { useStore } from '../store/useStore';
import { LiveSessionCard } from '../components/LiveSessionCard';
import { SkeletonCard } from '../components/SkeletonCard';

interface DashboardScreenProps {
  onNavigateToBooking: () => void;
}

// Staggered Entrance Animation for Room Roster Tickets
const StaggeredCard: React.FC<{ index: number; children: React.ReactNode }> = ({
  index,
  children,
}) => {
  const cardFade = useRef(new Animated.Value(0)).current;
  const cardSlide = useRef(new Animated.Value(14)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(cardFade, {
        toValue: 1,
        duration: 320,
        delay: Math.min(index * 55, 220),
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(cardSlide, {
        toValue: 0,
        duration: 320,
        delay: Math.min(index * 55, 220),
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [cardFade, cardSlide, index]);

  return (
    <Animated.View
      style={{
        opacity: cardFade,
        transform: [{ translateY: cardSlide }],
      }}
    >
      {children}
    </Animated.View>
  );
};

export const DashboardScreen: React.FC<DashboardScreenProps> = ({ onNavigateToBooking }) => {
  const { liveSessions, setLiveSessions, selectSession } = useStore();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchSessions = useCallback(async () => {
    try {
      const sessions = await api.getLiveSessions();
      setLiveSessions(sessions);
    } catch (err) {
      console.error('Failed to poll live sessions:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [setLiveSessions]);

  useEffect(() => {
    fetchSessions();

    // Step 1: Poll GET /api/sessions/live every 30 seconds
    const interval = setInterval(() => {
      fetchSessions();
    }, 30000);

    return () => clearInterval(interval);
  }, [fetchSessions]);

  const handleBookSession = (session: LiveSession) => {
    selectSession({
      id: session.id,
      name: session.name,
      participant_limit: session.participant_limit,
      is_strict_lockdown: session.is_strict_lockdown,
    });
    onNavigateToBooking();
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            fetchSessions();
          }}
          tintColor="#EFECE6"
        />
      }
    >
      {/* Rehearsal Header */}
      <View style={styles.headerBox}>
        <Text style={styles.headerSubtitle}>CLAIM YOUR RIG</Text>
        <Text style={styles.headerTitle}>BOOK YOUR SLOT</Text>
      </View>

      {/* Room Roster: Concert Ticket Stub Cards */}
      <View style={styles.sessionsList}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionHeaderLeft}>
            <Text style={styles.sectionTitle}>SESSION TYPES</Text>
            <Text style={styles.sectionSubtitle}>SELECT A PERFORATED PASS TO ENTER</Text>
          </View>
          <TouchableOpacity
            onPress={onNavigateToBooking}
            style={styles.quickBookBtn}
            accessibilityRole="button"
            accessibilityLabel="Create new booking pass"
          >
            <Text style={styles.newBookingLink}>+ NEW PASS</Text>
          </TouchableOpacity>
        </View>

        {loading && !refreshing ? (
          <View>
            <SkeletonCard height={124} lines={2} />
            <SkeletonCard height={124} lines={2} />
            <SkeletonCard height={124} lines={2} />
          </View>
        ) : (
          liveSessions.map((session, index) => (
            <StaggeredCard key={session.id} index={index}>
              <LiveSessionCard
                session={session}
                onBookSession={handleBookSession}
              />
            </StaggeredCard>
          ))
        )}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  content: {
    padding: 16,
    paddingBottom: 48,
  },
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
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  headerTitle: {
    color: '#EFECE6',
    fontSize: 26,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    letterSpacing: 1.2,
    fontFamily: Platform.select({
      web: '"Anton", "Oswald", "Arial Black", sans-serif',
      default: 'Anton',
    }),
  },
  sessionsList: {
    marginTop: 4,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    borderBottomWidth: 2,
    borderBottomColor: '#3F3F46',
    paddingBottom: 10,
  },
  sectionHeaderLeft: {
    flex: 1,
    paddingRight: 10,
  },
  sectionTitle: {
    color: '#EFECE6',
    fontSize: 18,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    letterSpacing: 1,
    fontFamily: Platform.select({
      web: '"Anton", "Oswald", "Arial Black", sans-serif',
      default: 'Anton',
    }),
  },
  sectionSubtitle: {
    color: '#9E9891',
    fontSize: 8.5,
    fontWeight: Platform.select({ web: '800', default: undefined }),
    letterSpacing: 0.5,
    marginTop: 2,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  quickBookBtn: {
    backgroundColor: '#C93032',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#EFECE6',
    flexShrink: 0,
  },
  newBookingLink: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    letterSpacing: 1,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  loadingBox: {
    padding: 30,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#18181B',
    borderWidth: 2,
    borderColor: '#3F3F46',
  },
  loadingText: {
    color: '#EFECE6',
    fontSize: 10,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    letterSpacing: 1.2,
    marginTop: 12,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
});
