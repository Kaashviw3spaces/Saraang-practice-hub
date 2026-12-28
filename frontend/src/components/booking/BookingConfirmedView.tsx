import React from 'react';
import { View, Text, ScrollView, Animated } from 'react-native';
import { formatTime12h } from '../../utils/date';
import { AnimatedPressable } from '../AnimatedPressable';
import { RockTextureOverlay } from '../RockTextureOverlay';
import { LightningSvg } from '../LightningSvg';
import { bookingWizardStyles as styles } from './bookingWizardStyles';

interface BookingConfirmedViewProps {
  booking: any;
  ticketFade: Animated.Value;
  ticketScale: Animated.Value;
  onDone: () => void;
}

export const BookingConfirmedView: React.FC<BookingConfirmedViewProps> = ({
  booking,
  ticketFade,
  ticketScale,
  onDone,
}) => {
  const isRecordingSuccess = (booking.session_name || '').toUpperCase().includes('RECORDING');
  const isMeetingSuccess = (booking.session_name || '').toUpperCase().includes('MEETING');

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Animated.View
        style={[
          styles.ticketCard,
          {
            opacity: ticketFade,
            transform: [{ scale: ticketScale }],
          },
        ]}
      >
        <RockTextureOverlay pattern="mesh" opacity={0.06} />

        <View style={styles.ticketHeaderRow}>
          <Text style={styles.bookingId}>PASS #{booking.id}</Text>
          <View style={styles.ticketBadge}>
            <LightningSvg color="#FFFFFF" size={10} style={{ marginRight: 4 }} />
            <Text style={styles.ticketBadgeText}>★ ALL ACCESS PASS</Text>
          </View>
        </View>

        <Text style={styles.ticketTitle}>{booking.session_name.toUpperCase()}</Text>
        <Text style={styles.ticketSession}>
          {isRecordingSuccess
            ? 'Booking Confirmed! Studio recording session locked in.'
            : isMeetingSuccess
            ? 'Booking Confirmed! Meeting session locked in.'
            : (booking.practice_mode || '').toUpperCase().includes('FULL BAND')
            ? 'Booking Confirmed! Full Band Rehearsal locked in.'
            : 'Booking Confirmed! Rehearsal slot locked in.'}
        </Text>

        <View style={styles.ticketGrid}>
          <View style={styles.ticketField}>
            <Text style={styles.ticketLabel}>ROOM // SESSION:</Text>
            <Text style={styles.ticketVal}>{booking.session_name}</Text>
          </View>
          {booking.practice_mode ? (
            <View style={styles.ticketField}>
              <Text style={styles.ticketLabel}>
                {isMeetingSuccess ? 'CONTEXT:' : 'MODE:'}
              </Text>
              <Text style={styles.ticketVal}>{booking.practice_mode}</Text>
            </View>
          ) : null}
          <View style={styles.ticketField}>
            <Text style={styles.ticketLabel}>DATE:</Text>
            <Text style={styles.ticketVal}>{booking.booking_date}</Text>
          </View>
          <View style={styles.ticketField}>
            <Text style={styles.ticketLabel}>WINDOW:</Text>
            <Text style={styles.ticketVal}>
              {formatTime12h(booking.start_time)}-{formatTime12h(booking.end_time)}
            </Text>
          </View>
          <View style={styles.ticketField}>
            <Text style={styles.ticketLabel}>
              {isMeetingSuccess ? 'PARTICIPANTS:' : 'PEOPLE PLAYING:'}
            </Text>
            <Text style={styles.ticketVal}>
              {booking.participant_count} {booking.participant_count === 1 ? 'Person' : 'People'}
            </Text>
          </View>
        </View>

        <Text style={styles.pushNote}>
          Automatic session reminders active at 45m and 60m marks.
        </Text>

        <AnimatedPressable
          style={styles.doneBtn}
          onPress={onDone}
          scaleTo={0.97}
          accessibilityRole="button"
          accessibilityLabel="View my bookings"
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
            <LightningSvg color="#0D0D10" size={13} style={{ marginRight: 6 }} />
            <Text style={styles.doneBtnText}>VIEW MY BOOKINGS →</Text>
          </View>
        </AnimatedPressable>
      </Animated.View>
    </ScrollView>
  );
};
