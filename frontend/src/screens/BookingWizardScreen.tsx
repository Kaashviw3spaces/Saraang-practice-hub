import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Animated,
  Easing,
} from 'react-native';
import { api, SessionType, Instrument, SlotAvailability } from '../api/client';
import { useStore } from '../store/useStore';
import { getLocalDateString, formatTime12h } from '../utils/date';
import { scheduleBookingReminders } from '../utils/localReminders';
import { AcousticRejectionModal } from '../components/AcousticRejectionModal';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { LightningSvg } from '../components/LightningSvg';
import { getSessionBandTag } from '../components/booking/wizardHelpers';
import { bookingWizardStyles as styles } from '../components/booking/bookingWizardStyles';
import { BookingConfirmedView } from '../components/booking/BookingConfirmedView';
import { SessionTicketStub } from '../components/booking/SessionTicketStub';
import { InstrumentSelectionSection } from '../components/booking/InstrumentSelectionSection';
import { DateTimeSlotSection } from '../components/booking/DateTimeSlotSection';

interface BookingWizardScreenProps {
  onBookingSuccess: () => void;
}

export const BookingWizardScreen: React.FC<BookingWizardScreenProps> = ({ onBookingSuccess }) => {
  const {
    wizard,
    selectSession,
    setPracticeMode,
    setMeetingContext,
    setBookingDateTime,
    setParticipantCount,
    setInstrumentQuantity,
    setAcousticPreview,
    setIsCheckingAcoustics,
    openRejectionModal,
    closeRejectionModal,
    resetWizard,
    showNotification,
  } = useStore();

  const [sessionTypes, setSessionTypes] = useState<SessionType[]>([]);
  const [instruments, setInstruments] = useState<Instrument[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successBooking, setSuccessBooking] = useState<any>(null);
  const [slots, setSlots] = useState<SlotAvailability[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [isSlotDropdownOpen, setIsSlotDropdownOpen] = useState(false);

  const stepFade = useRef(new Animated.Value(1)).current;
  const stepSlide = useRef(new Animated.Value(0)).current;
  const dropdownAnim = useRef(new Animated.Value(0)).current;
  const ticketFade = useRef(new Animated.Value(0)).current;
  const ticketScale = useRef(new Animated.Value(0.92)).current;

  const notify = useCallback(
    (title: string, message: string, type: 'warning' | 'alert' | 'info' = 'warning') => {
      showNotification({ title, message, type });
    },
    [showNotification]
  );

  useEffect(() => {
    stepFade.setValue(0.3);
    stepSlide.setValue(10);
    Animated.parallel([
      Animated.timing(stepFade, {
        toValue: 1,
        duration: 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(stepSlide, {
        toValue: 0,
        friction: 8,
        tension: 100,
        useNativeDriver: true,
      }),
    ]).start();
  }, [wizard.selectedSession?.id]);

  useEffect(() => {
    Animated.spring(dropdownAnim, {
      toValue: isSlotDropdownOpen ? 1 : 0,
      friction: 8,
      tension: 90,
      useNativeDriver: false,
    }).start();
  }, [isSlotDropdownOpen, dropdownAnim]);

  useEffect(() => {
    if (successBooking) {
      ticketFade.setValue(0);
      ticketScale.setValue(0.92);
      Animated.parallel([
        Animated.timing(ticketFade, {
          toValue: 1,
          duration: 300,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.spring(ticketScale, {
          toValue: 1,
          friction: 6,
          tension: 80,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [successBooking, ticketFade, ticketScale]);

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        const [st, inst] = await Promise.all([api.getSessionTypes(), api.getInstruments()]);
        setSessionTypes(st);
        setInstruments(inst);
        if (!wizard.selectedSession && st.length > 0) {
          selectSession(st[0]);
        }
      } catch (err) {
        console.error('Failed to load booking catalogues:', err);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, []);

  useEffect(() => {
    if (sessionTypes.length > 0 && !wizard.selectedSession) {
      selectSession(sessionTypes[0]);
    }
  }, [sessionTypes, wizard.selectedSession, selectSession]);

  const runAcousticCheck = useCallback(async () => {
    if (!wizard.selectedSession) return;
    const selectedInstrumentsList = Object.entries(wizard.instruments).map(([id, qty]) => ({
      instrument_id: parseInt(id, 10),
      quantity: qty,
    }));

    try {
      setIsCheckingAcoustics(true);
      const res = await api.checkAcoustics({
        session_type_id: wizard.selectedSession.id,
        practice_mode: wizard.practiceMode,
        instruments: selectedInstrumentsList,
      });
      setAcousticPreview(res);
    } catch (err) {
      console.error('Acoustic dry-run failed:', err);
    } finally {
      setIsCheckingAcoustics(false);
    }
  }, [wizard.selectedSession, wizard.instruments, wizard.practiceMode]);

  useEffect(() => {
    if (wizard.selectedSession) {
      const timer = setTimeout(() => {
        runAcousticCheck();
      }, 400);
      return () => clearTimeout(timer);
    }
  }, [wizard.selectedSession?.id, wizard.instruments, wizard.practiceMode, runAcousticCheck]);

  useEffect(() => {
    if (!wizard.selectedSession) return;
    let isMounted = true;
    const fetchSlots = async () => {
      try {
        setLoadingSlots(true);
        const data = await api.getSessionSlots(wizard.selectedSession!.id, wizard.bookingDate);
        if (!isMounted) return;
        const returnedSlots = data.slots || [];
        setSlots(returnedSlots);

        const isSolo = wizard.practiceMode.toUpperCase() === 'SOLO PRACTICE';
        const isSessionA = (wizard.selectedSession?.name || '').toUpperCase().includes('SESSION A');
        const isFullBandA = isSessionA && wizard.practiceMode.toUpperCase() === 'FULL BAND REHEARSAL';
        const isSlotValid = (s: SlotAvailability) => {
          if (!s.is_available) return false;
          if (isSolo && (s.current_participants || 0) > 0) return false;
          if (isFullBandA && (s.current_participants || 0) > 0) return false;
          return (s.current_participants || 0) < (s.max_participants || 8);
        };

        const currentSlot = returnedSlots.find((s) => s.start_time === wizard.startTime);
        if (!currentSlot || !isSlotValid(currentSlot)) {
          const firstAvail = returnedSlots.find(isSlotValid);
          if (firstAvail) {
            setBookingDateTime(wizard.bookingDate, firstAvail.start_time, 60);
          }
        }
      } catch (err) {
        console.error('Failed to load slots availability:', err);
      } finally {
        if (isMounted) setLoadingSlots(false);
      }
    };
    fetchSlots();
    return () => {
      isMounted = false;
    };
  }, [wizard.step, wizard.selectedSession?.id, wizard.bookingDate, wizard.practiceMode]);

  const handleConfirmReservation = async () => {
    if (!wizard.selectedSession) return;

    const sNameUpper = (wizard.selectedSession.name || '').toUpperCase();
    const isRecording = sNameUpper.includes('RECORDING');
    const isMeeting = sNameUpper.includes('MEETING');
    const isJamSession = sNameUpper.includes('JAM');
    const isSessionA = sNameUpper.includes('SESSION A');
    const isFullBandA = isSessionA && wizard.practiceMode.toUpperCase() === 'FULL BAND REHEARSAL';
    const isSolo = wizard.practiceMode.toUpperCase() === 'SOLO PRACTICE';
    const isRecordingSolo = isRecording && wizard.practiceMode.toUpperCase().includes('SOLO');
    const isRecordingGroup = isRecording && wizard.practiceMode.toUpperCase().includes('GROUP');

    const startHour = parseInt(wizard.startTime.split(':')[0], 10);
    if (isNaN(startHour) || startHour < 6 || startHour >= 23) {
      notify(
        'OPERATING HOURS NOTICE',
        isRecording
          ? 'Recording sessions are only available between 6:00 AM and 11:00 PM. Please select an available slot.'
          : 'Rehearsals are only available between 6:00 AM and 11:00 PM. Please select an available slot.'
      );
      return;
    }

    const selectedSlot = slots.find((s) => s.start_time === wizard.startTime);
    if (selectedSlot && !selectedSlot.is_available) {
      notify('SLOT UNAVAILABLE', `The ${selectedSlot.label} slot is ${selectedSlot.status}. Please select an available slot.`);
      return;
    }

    if (isSolo && selectedSlot && (selectedSlot.current_participants || 0) > 0) {
      notify(
        'SOLO PRACTICE NOTICE',
        'Solo practice requires an empty room. Please select an empty slot or choose Collaborative Practice.'
      );
      return;
    }

    if (isFullBandA && selectedSlot && ((selectedSlot.current_participants || 0) > 0 || !selectedSlot.is_available)) {
      notify(
        'FULL BAND EXCLUSIVITY',
        'Full band rehearsal reserves the entire room. Please select an empty available slot.'
      );
      return;
    }

    if (isRecording && selectedSlot && (selectedSlot.current_participants || 0) > 0) {
      notify(
        'RECORDING STUDIO ISOLATION',
        'Recording sessions require complete room isolation. Please select an empty available slot.'
      );
      return;
    }

    if (isFullBandA) {
      if (!wizard.participantCount || wizard.participantCount < 1) {
        notify('PARTICIPANTS REQUIRED', 'Please enter the number of band members (1 to 11).');
        return;
      }
      if (wizard.participantCount > 11) {
        notify(
          'PARTICIPANT LIMIT EXCEEDED',
          `Full Band Rehearsal limit is 11 musicians. You entered ${wizard.participantCount}.`
        );
        return;
      }
    }

    const endHour = startHour + 1;
    const formattedEndTime = `${String(endHour).padStart(2, '0')}:00:00`;

    const selectedInstrumentsList = Object.entries(wizard.instruments)
      .filter(([_, qty]) => qty > 0)
      .map(([id, qty]) => ({
        instrument_id: parseInt(id, 10),
        quantity: qty,
      }));

    const totalInstrumentsSelected = Object.values(wizard.instruments).reduce((sum, q) => sum + q, 0);

    if (!isMeeting && !isFullBandA && selectedInstrumentsList.length === 0) {
      notify(
        'INSTRUMENT REQUIRED',
        isJamSession
          ? 'Please select the instruments being used for your jam session.'
          : isRecording
          ? 'Please select the instrument(s) to record.'
          : 'Please select your instrument before confirming reservation.'
      );
      return;
    }

    if (isJamSession && totalInstrumentsSelected > 8) {
      notify(
        'CONSTRAINT EXCEEDED',
        `Constraint For Jam Session Max: 8. Currently selected: ${totalInstrumentsSelected}.`
      );
      return;
    }

    if (isRecordingSolo && totalInstrumentsSelected !== 1) {
      notify(
        'SOLO RECORDING CONSTRAINT',
        `Solo Recording requires exactly 1 instrument. Currently selected: ${totalInstrumentsSelected}.`
      );
      return;
    }

    if (isRecordingGroup && totalInstrumentsSelected > 4) {
      notify(
        'CONSTRAINT EXCEEDED',
        `Constraint For Recording Session Max: 4. Currently selected: ${totalInstrumentsSelected}.`
      );
      return;
    }

    const maxAllowedLimit = isFullBandA ? 11 : wizard.selectedSession.participant_limit;
    const peoplePlaying = isMeeting
      ? Math.max(1, Math.min(wizard.selectedSession.participant_limit, wizard.participantCount || 2))
      : isFullBandA
      ? Math.max(1, Math.min(11, wizard.participantCount || 4))
      : isJamSession
      ? Math.min(8, Math.max(1, totalInstrumentsSelected))
      : isRecording
      ? isRecordingSolo
        ? 1
        : Math.min(4, Math.max(1, totalInstrumentsSelected))
      : 1;

    if (peoplePlaying > maxAllowedLimit) {
      notify(
        'PARTICIPANT LIMIT EXCEEDED',
        `The number of people playing (${peoplePlaying}) exceeds the limit of ${maxAllowedLimit} for ${wizard.selectedSession.name}.`
      );
      return;
    }

    const meetingCtx = wizard.meetingContext.trim();
    const finalPracticeMode = isMeeting
      ? meetingCtx || 'General Discussion'
      : isFullBandA
      ? 'Full Band Rehearsal'
      : wizard.practiceMode;

    if (wizard.bookingDate.trim() < getLocalDateString()) {
      openRejectionModal('Cannot book a slot for a past date. Please choose today or a future date.');
      notify(
        'PAST DATE REJECTED',
        'You cannot book a slot from a previous day. Please select today or a future date.',
        'alert'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await api.createBooking({
        session_type_id: wizard.selectedSession.id,
        booking_date: wizard.bookingDate,
        start_time: wizard.startTime,
        end_time: formattedEndTime,
        practice_mode: finalPracticeMode,
        participant_count: peoplePlaying,
        instruments: selectedInstrumentsList,
      });
      setSuccessBooking(res);
      scheduleBookingReminders({
        id: res.id,
        session_name: res.session_name,
        booking_date: res.booking_date,
        end_time: res.end_time,
      });
      const hasAcousticWarnings = (res.acoustic_warnings || []).length > 0;
      const warningSuffix = hasAcousticWarnings ? ` Acoustic notice: ${res.acoustic_warnings![0]}` : '';
      const windowLabel = `${formatTime12h(res.start_time)}-${formatTime12h(res.end_time)}`;
      showNotification({
        title: hasAcousticWarnings ? 'BOOKED WITH ACOUSTIC WARNING' : 'BOOKING CONFIRMED',
        message:
          (isRecording
            ? `Booking Confirmed! Your ${res.session_name} studio recording slot is locked in (${windowLabel}).`
            : isMeeting
            ? `Booking Confirmed! Your ${res.session_name} slot is locked in (${windowLabel}).`
            : isFullBandA
            ? `Booking Confirmed! Your ${res.session_name} Full Band Rehearsal is locked in (${windowLabel}). Private room reserved.`
            : `Booking Confirmed! Your ${res.session_name} rehearsal slot is locked in (${windowLabel}).`) + warningSuffix,
        type: hasAcousticWarnings ? 'warning' : 'success',
      });
    } catch (err: any) {
      const status = err.response?.status;
      const detail = err.response?.data?.detail;

      if (status === 400 && detail) {
        if (typeof detail === 'object' && detail.ai_acoustics?.reason) {
          openRejectionModal(detail.ai_acoustics.reason, detail.ai_acoustics);
        } else if (typeof detail === 'object' && detail.message) {
          openRejectionModal(detail.message, detail);
        } else if (typeof detail === 'string') {
          notify('BOOKING NOTICE', detail, 'warning');
        } else {
          notify('BOOKING ERROR', detail.message || 'Booking request could not be confirmed.', 'alert');
        }
      } else {
        notify('BOOKING ERROR', err.response?.data?.detail || 'An unexpected error occurred.', 'alert');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.centerBox}>
        <ActivityIndicator size="large" color="#FFFFFF" />
        <Text style={styles.loadingText}>LOADING ROOM SPECIFICATIONS...</Text>
      </View>
    );
  }

  if (successBooking) {
    return (
      <BookingConfirmedView
        booking={successBooking}
        ticketFade={ticketFade}
        ticketScale={ticketScale}
        onDone={() => {
          setSuccessBooking(null);
          resetWizard();
          onBookingSuccess();
        }}
      />
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.headerBox}>
        <Text style={styles.headerSubtitle}>LOCK IN TIME</Text>
        <Text style={styles.headerTitle}>
          {wizard.selectedSession?.name?.toUpperCase().includes('RECORDING')
            ? 'RECORDING STUDIO BOOKING'
            : 'REHEARSAL ROOM BOOKING'}
        </Text>
      </View>

      <View style={styles.roomSelectorRow}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.roomSelectorScroll}
        >
          {sessionTypes.map((session) => {
            const isSelected = wizard.selectedSession?.id === session.id;
            return (
              <TouchableOpacity
                key={session.id}
                style={[styles.roomPill, isSelected && styles.roomPillSelected]}
                onPress={() => selectSession(session)}
                activeOpacity={0.8}
                accessibilityRole="tab"
                accessibilityLabel={session.name}
                accessibilityState={{ selected: isSelected }}
              >
                {isSelected && <View style={styles.roomPillDot} />}
                <Text style={[styles.roomPillText, isSelected && styles.roomPillTextSelected]}>
                  {session.name.toUpperCase()}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {wizard.selectedSession && (() => {
        const sessionNameUpper = (wizard.selectedSession.name || '').toUpperCase();
        const isMeetingSession = sessionNameUpper.includes('MEETING');
        const isSessionA = sessionNameUpper.includes('SESSION A');
        const isSessionB = sessionNameUpper.includes('SESSION B');
        const isJamSession = sessionNameUpper.includes('JAM');
        const isRecordingSession = sessionNameUpper.includes('RECORDING');
        const isFullBandA = isSessionA && wizard.practiceMode.toUpperCase() === 'FULL BAND REHEARSAL';
        const isRecordingSolo = isRecordingSession && wizard.practiceMode.toUpperCase().includes('SOLO');
        const isRecordingGroup = isRecordingSession && wizard.practiceMode.toUpperCase().includes('GROUP');
        const isSoloPractice = wizard.practiceMode.toUpperCase() === 'SOLO PRACTICE' || isRecordingSolo;
        const participantLimit = wizard.selectedSession.participant_limit;
        const effectiveParticipantLimit = isFullBandA ? 11 : participantLimit;

        const practiceModes = (() => {
          if (isMeetingSession) return [];
          if (isRecordingSession) return ['Solo Recording', 'Group Recording'];
          if (isSessionB) return ['Collaborative Practice'];
          if (isSessionA) return ['Solo Practice', 'Collaborative Practice', 'Full Band Rehearsal'];
          return ['Collaborative Practice'];
        })();

        const totalInstrumentsCount = Object.values(wizard.instruments).reduce((sum, q) => sum + q, 0);

        const allowedInstruments = instruments.filter((inst) => {
          const n = inst.name.toLowerCase();
          const isDrumsOrEG = n.includes('drum') || n.includes('electric guitar');
          if (isSessionA) return isDrumsOrEG;
          if (isSessionB) return !isDrumsOrEG;
          return true;
        });

        const activeWarnings = (wizard.acousticPreview?.warnings || []).filter(
          (w) => !w.toLowerCase().includes('recording lockdown active in live studio')
        );

        return (
          <Animated.View style={{ opacity: stepFade, transform: [{ translateY: stepSlide }] }}>
            <SessionTicketStub
              sessionName={wizard.selectedSession.name}
              effectiveParticipantLimit={effectiveParticipantLimit}
              bandMeta={getSessionBandTag(wizard.selectedSession.name)}
            />

            {practiceModes.length > 0 && (
              <View style={styles.formGroup}>
                <Text style={styles.fieldLabel}>
                  {isRecordingSession ? 'RECORDING MODE:' : 'PRACTICE MODE:'}
                </Text>
                <View style={styles.modeRow}>
                  {practiceModes.map((mode) => {
                    const isSelected = wizard.practiceMode.toLowerCase() === mode.toLowerCase();
                    return (
                      <AnimatedPressable
                        key={mode}
                        style={[styles.modeBtn, isSelected && styles.modeBtnSelected]}
                        onPress={() => setPracticeMode(mode)}
                        scaleTo={0.96}
                        accessibilityRole="radio"
                        accessibilityLabel={mode}
                        accessibilityState={{ selected: isSelected }}
                      >
                        <View style={styles.modeBtnContent}>
                          {isSelected && <View style={styles.modeBtnDot} />}
                          <Text style={[styles.modeBtnText, isSelected && styles.modeBtnTextSelected]}>
                            {mode.toUpperCase()}
                          </Text>
                        </View>
                      </AnimatedPressable>
                    );
                  })}
                </View>
              </View>
            )}

            <InstrumentSelectionSection
              isMeetingSession={isMeetingSession}
              isFullBandA={isFullBandA}
              isJamSession={isJamSession}
              isRecordingGroup={isRecordingGroup}
              isRecordingSolo={isRecordingSolo}
              isSessionA={isSessionA}
              isSessionB={isSessionB}
              isSoloPractice={isSoloPractice}
              meetingContext={wizard.meetingContext}
              onMeetingContextChange={setMeetingContext}
              allowedInstruments={allowedInstruments}
              selectedInstruments={wizard.instruments}
              totalInstrumentsCount={totalInstrumentsCount}
              onSetQuantity={setInstrumentQuantity}
              onNotice={notify}
            />

            {activeWarnings.length > 0 && (
              <View style={styles.warningBox} accessibilityLiveRegion="polite">
                <Text style={styles.warningText}>⚠️ {activeWarnings[0]}</Text>
              </View>
            )}

            <DateTimeSlotSection
              selectedSessionName={wizard.selectedSession.name}
              bookingDate={wizard.bookingDate}
              startTime={wizard.startTime}
              participantCount={wizard.participantCount}
              participantLimit={participantLimit}
              effectiveParticipantLimit={effectiveParticipantLimit}
              totalInstrumentsCount={totalInstrumentsCount}
              isSessionA={isSessionA}
              isSessionB={isSessionB}
              isSoloPractice={isSoloPractice}
              isJamSession={isJamSession}
              isRecordingSession={isRecordingSession}
              isRecordingSolo={isRecordingSolo}
              isRecordingGroup={isRecordingGroup}
              isMeetingSession={isMeetingSession}
              isFullBandA={isFullBandA}
              slots={slots}
              loadingSlots={loadingSlots}
              isSlotDropdownOpen={isSlotDropdownOpen}
              dropdownAnim={dropdownAnim}
              onToggleDropdown={() => setIsSlotDropdownOpen((prev) => !prev)}
              onSelectDateTime={(d, st) => setBookingDateTime(d, st, 60)}
              onParticipantCountChange={setParticipantCount}
              onNotice={notify}
            />

            <AnimatedPressable
              style={[styles.confirmBtn, isSubmitting && styles.confirmBtnDisabled]}
              onPress={handleConfirmReservation}
              disabled={isSubmitting}
              scaleTo={0.98}
              accessibilityRole="button"
              accessibilityLabel={
                isRecordingSession
                  ? 'Confirm recording reservation'
                  : isFullBandA
                  ? 'Confirm full band reservation'
                  : 'Confirm reservation'
              }
              accessibilityState={{ busy: isSubmitting, disabled: isSubmitting }}
            >
              {isSubmitting ? (
                <ActivityIndicator color="rgba(176, 218, 48, 0.75)" />
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
                  <LightningSvg color="rgba(176, 218, 48, 0.75)" size={14} style={{ marginRight: 8 }} />
                  <Text style={styles.confirmBtnText}>
                    {isRecordingSession
                      ? 'CONFIRM RECORDING RESERVATION'
                      : isFullBandA
                      ? 'CONFIRM FULL BAND RESERVATION'
                      : 'CONFIRM RESERVATION'}
                  </Text>
                </View>
              )}
            </AnimatedPressable>
          </Animated.View>
        );
      })()}

      <AcousticRejectionModal
        visible={wizard.rejectionModal.isOpen}
        reason={wizard.rejectionModal.reason}
        details={wizard.rejectionModal.details}
        onClose={closeRejectionModal}
        onAdjustInstruments={closeRejectionModal}
      />
    </ScrollView>
  );
};
