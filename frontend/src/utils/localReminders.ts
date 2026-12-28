import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { formatTime12h } from './date';

export const REMINDERS_CHANNEL_ID = 'rehearsal-reminders';

/**
 * Ensures the high-priority Android notification channel exists so scheduled
 * and push alerts wake the lock screen with sound even while the app is closed.
 */
export const ensureRemindersChannel = async (): Promise<void> => {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync(REMINDERS_CHANNEL_ID, {
      name: 'Rehearsal Reminders',
      importance: Notifications.AndroidImportance.MAX,
      sound: 'default',
      vibrationPattern: [0, 250, 250, 250],
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
  } catch {
    // Safe no-op on simulators / environments without channel support
  }
};

/**
 * Parses a campus booking date/time string as IST (+05:30) so local reminders
 * trigger at the exact campus time regardless of the phone's timezone setting.
 */
const parseCampusDateTime = (bookingDate: string, timeStr: string): Date => {
  const cleanTime = timeStr.slice(0, 8).padEnd(8, ':00');
  return new Date(`${bookingDate}T${cleanTime}+05:30`);
};

interface SchedulableBooking {
  id: number;
  session_name: string;
  booking_date: string;
  end_time: string;
}

/**
 * Schedules exact-second on-device notifications for a confirmed booking:
 *  1) 15 minutes before slot ends (rebook or vacate)
 *  2) Exactly when slot ends (session over)
 * Works offline on Android/iOS even when the app is closed or phone is locked.
 * Gracefully no-ops on Web or if notification permission has not been granted.
 */
export const scheduleBookingReminders = async (booking: SchedulableBooking): Promise<void> => {
  if (Platform.OS === 'web') return;

  try {
    const { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') return;

    await ensureRemindersChannel();
    await cancelBookingReminders(booking.id);

    const endAt = parseCampusDateTime(booking.booking_date, booking.end_time);
    const warnAt = new Date(endAt.getTime() - 15 * 60 * 1000);
    const nowMs = Date.now();
    const endLabel = formatTime12h(booking.end_time);

    if (warnAt.getTime() > nowMs) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: '⚠️ 15 MINS REMAINING // REBOOK OR VACATE',
          body: `Your ${booking.session_name} slot ends at ${endLabel}. Rebook an upcoming slot or prepare to vacate.`,
          sound: 'default',
          priority: Notifications.AndroidNotificationPriority.MAX,
          data: { booking_id: booking.id, type: 'warning', action: 'rebook_or_vacate' },
        },
        trigger: {
          date: warnAt,
          channelId: REMINDERS_CHANNEL_ID,
        },
      });
    }

    if (endAt.getTime() > nowMs) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: '🛑 SESSION IS NOW OVER // PLEASE VACATE',
          body: `Your ${booking.session_name} slot ended at ${endLabel}. Please pack up and vacate for the next band.`,
          sound: 'default',
          priority: Notifications.AndroidNotificationPriority.MAX,
          data: { booking_id: booking.id, type: 'alert', action: 'session_over' },
        },
        trigger: {
          date: endAt,
          channelId: REMINDERS_CHANNEL_ID,
        },
      });
    }
  } catch {
    // Non-blocking: booking confirmation must never fail due to local notification errors
  }
};

/**
 * Cancels any pending on-device reminders tied to the given booking ID.
 */
export const cancelBookingReminders = async (bookingId: number): Promise<void> => {
  if (Platform.OS === 'web') return;

  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const matching = scheduled.filter(
      (item) => Number(item.content?.data?.booking_id) === Number(bookingId)
    );
    await Promise.all(
      matching.map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier))
    );
  } catch {
    // Non-blocking cleanup
  }
};
