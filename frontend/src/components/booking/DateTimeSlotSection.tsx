import React from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Animated,
} from 'react-native';
import { SlotAvailability } from '../../api/client';
import { getLocalDateString } from '../../utils/date';
import { AnimatedPressable } from '../AnimatedPressable';
import { LightningSvg } from '../LightningSvg';
import { bookingWizardStyles as styles } from './bookingWizardStyles';

interface DateTimeSlotSectionProps {
  selectedSessionName: string;
  bookingDate: string;
  startTime: string;
  participantCount: number;
  participantLimit: number;
  effectiveParticipantLimit: number;
  totalInstrumentsCount: number;
  isSessionA: boolean;
  isSessionB: boolean;
  isSoloPractice: boolean;
  isJamSession: boolean;
  isRecordingSession: boolean;
  isRecordingSolo: boolean;
  isRecordingGroup: boolean;
  isMeetingSession: boolean;
  isFullBandA: boolean;
  slots: SlotAvailability[];
  loadingSlots: boolean;
  isSlotDropdownOpen: boolean;
  dropdownAnim: Animated.Value;
  onToggleDropdown: () => void;
  onSelectDateTime: (date: string, startTime: string) => void;
  onParticipantCountChange: (count: number) => void;
  onNotice: (title: string, message: string, type?: 'warning' | 'alert' | 'info') => void;
}

export const DateTimeSlotSection: React.FC<DateTimeSlotSectionProps> = ({
  selectedSessionName,
  bookingDate,
  startTime,
  participantCount,
  participantLimit,
  effectiveParticipantLimit,
  totalInstrumentsCount,
  isSessionA,
  isSessionB,
  isSoloPractice,
  isJamSession,
  isRecordingSession,
  isRecordingSolo,
  isRecordingGroup,
  isMeetingSession,
  isFullBandA,
  slots,
  loadingSlots,
  isSlotDropdownOpen,
  dropdownAnim,
  onToggleDropdown,
  onSelectDateTime,
  onParticipantCountChange,
  onNotice,
}) => {
  const todayStr = getLocalDateString();
  const tomorrowStr = getLocalDateString(1);

  const selectedSlot = slots.find((s) => s.start_time === startTime);
  const maxCapacity = selectedSlot?.max_participants || effectiveParticipantLimit;
  const existingParticipants = selectedSlot?.current_participants || 0;
  const isSlotFull = existingParticipants >= maxCapacity;
  const isSlotSoloBlocked = isSoloPractice && existingParticipants > 0;
  const isJamOccupied = isJamSession && (existingParticipants > 0 || !selectedSlot?.is_available);
  const isRecordingOccupied = isRecordingSession && (existingParticipants > 0 || !selectedSlot?.is_available);
  const isMeetingOccupied = isMeetingSession && (existingParticipants > 0 || !selectedSlot?.is_available);
  const isFullBandOccupied = isFullBandA && (existingParticipants > 0 || !selectedSlot?.is_available);
  const isPastDate = /^\d{4}-\d{2}-\d{2}$/.test(bookingDate.trim()) && bookingDate.trim() < todayStr;
  const isReserved =
    isPastDate ||
    !selectedSlot?.is_available ||
    isSlotFull ||
    isSlotSoloBlocked ||
    isJamOccupied ||
    isRecordingOccupied ||
    isMeetingOccupied ||
    isFullBandOccupied;
  const nextTotalParticipants = Math.min(maxCapacity, existingParticipants + 1);

  return (
    <View>
      {/* Date Input */}
      <View style={styles.formGroup}>
        <Text style={styles.fieldLabel}>DATE (YYYY-MM-DD):</Text>
        <TextInput
          style={[styles.textInput, isPastDate && styles.pastDateInput]}
          value={bookingDate}
          onChangeText={(val) => onSelectDateTime(val, startTime)}
          placeholder={todayStr}
          placeholderTextColor="#666666"
          accessibilityLabel="Booking date in YYYY-MM-DD format"
        />
        {isPastDate && (
          <View style={styles.pastDateErrorBox} accessibilityLiveRegion="polite">
            <Text style={styles.pastDateErrorText}>
              Please choose today ({todayStr}) or a future date.
            </Text>
          </View>
        )}
        <View style={styles.quickDateRow}>
          <AnimatedPressable
            style={[styles.quickDateBtn, bookingDate === todayStr && styles.quickDateBtnTodaySelected]}
            onPress={() => onSelectDateTime(todayStr, startTime)}
            scaleTo={0.96}
            containerStyle={{ flex: 1 }}
            accessibilityRole="button"
            accessibilityLabel={`Select today, ${todayStr}`}
            accessibilityState={{ selected: bookingDate === todayStr }}
          >
            <View style={styles.quickDateInner}>
              <LightningSvg
                color={bookingDate === todayStr ? '#F87171' : '#8A8A96'}
                size={11}
                style={{ marginRight: 6 }}
              />
              <Text style={[styles.quickDateBtnText, bookingDate === todayStr && styles.quickDateBtnTextSelected]}>
                TODAY
              </Text>
            </View>
          </AnimatedPressable>
          <AnimatedPressable
            style={[styles.quickDateBtn, bookingDate === tomorrowStr && styles.quickDateBtnTomorrowSelected]}
            onPress={() => onSelectDateTime(tomorrowStr, startTime)}
            scaleTo={0.96}
            containerStyle={{ flex: 1 }}
            accessibilityRole="button"
            accessibilityLabel={`Select tomorrow, ${tomorrowStr}`}
            accessibilityState={{ selected: bookingDate === tomorrowStr }}
          >
            <View style={styles.quickDateInner}>
              <LightningSvg
                color={bookingDate === tomorrowStr ? '#F87171' : '#8A8A96'}
                size={11}
                style={{ marginRight: 6 }}
              />
              <Text style={[styles.quickDateBtnText, bookingDate === tomorrowStr && styles.quickDateBtnTomorrowTextSelected]}>
                TOMORROW
              </Text>
            </View>
          </AnimatedPressable>
        </View>
      </View>

      {/* Minimalist 1-Hour Time Slot Dropdown */}
      <View style={styles.formGroup}>
        <View style={styles.timeDropdownHeader}>
          <Text style={styles.fieldLabel}>TIME SLOT (1-HOUR SESSIONS):</Text>
          {loadingSlots && (
            <View style={styles.loadingSlotsRow}>
              <ActivityIndicator size="small" color="#FFFFFF" />
              <Text style={styles.loadingSlotsText}>REFRESHING...</Text>
            </View>
          )}
        </View>

        <View style={styles.dropdownContainer}>
          <TouchableOpacity
            style={[styles.dropdownTrigger, isSlotDropdownOpen && styles.dropdownTriggerOpen]}
            activeOpacity={0.8}
            onPress={onToggleDropdown}
            accessibilityRole="button"
            accessibilityLabel={
              selectedSlot
                ? `Time slot ${selectedSlot.label}, ${selectedSlot.is_available ? 'selected' : 'reserved'}. Tap to change.`
                : 'Select an available 1-hour time slot'
            }
            accessibilityState={{ expanded: isSlotDropdownOpen }}
          >
            <View style={styles.dropdownLeft}>
              <Text style={styles.dropdownTimeIcon}>🕒</Text>
              <View style={styles.dropdownTriggerTextCol}>
                <Text
                  style={[styles.dropdownValueText, !selectedSlot && styles.dropdownPlaceholderText]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                >
                  {selectedSlot ? selectedSlot.label : 'Select an available 1-hour slot...'}
                </Text>
                {selectedSlot && (
                  <Text style={styles.dropdownActiveSessionSub}>
                    {selectedSlot.active_session_name || selectedSlot.booked_session_name
                      ? `ACTIVE SESSION: ${(selectedSlot.active_session_name || selectedSlot.booked_session_name)!.toUpperCase()}`
                      : 'STATUS: AVAILABLE'}
                  </Text>
                )}
              </View>
            </View>

            <View style={styles.dropdownRight}>
              {selectedSlot && (
                <View
                  style={[
                    styles.dropdownBadge,
                    !selectedSlot.is_available ? styles.dropdownBadgeReserved : styles.dropdownBadgeSelected,
                  ]}
                >
                  <Text
                    style={[
                      styles.dropdownBadgeText,
                      !selectedSlot.is_available ? styles.dropdownBadgeTextReserved : styles.dropdownBadgeTextSelected,
                    ]}
                  >
                    {!selectedSlot.is_available ? 'RESERVED' : '✓ SELECTED'}
                  </Text>
                </View>
              )}
              <Animated.Text
                style={[
                  styles.dropdownChevron,
                  {
                    transform: [
                      {
                        rotate: dropdownAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: ['0deg', '180deg'],
                        }),
                      },
                    ],
                  },
                ]}
              >
                ▼
              </Animated.Text>
            </View>
          </TouchableOpacity>

          {selectedSlot && selectedSlot.instruments_summary && selectedSlot.instruments_summary.length > 0 && (
            <View style={styles.activeSlotCallout}>
              <Text style={styles.activeSlotCalloutTitle}>
                👥 CURRENTLY PLAYING IN THIS SLOT ({selectedSlot.current_participants}/{selectedSlot.max_participants || participantLimit}):
              </Text>
              <Text style={styles.activeSlotCalloutText}>
                {selectedSlot.instruments_summary.join(' • ')}
              </Text>
            </View>
          )}

          {isSlotDropdownOpen && (
            <Animated.View
              style={[
                styles.dropdownMenu,
                {
                  maxHeight: dropdownAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, 240],
                  }),
                  opacity: dropdownAnim.interpolate({
                    inputRange: [0, 0.2, 1],
                    outputRange: [0, 0.4, 1],
                  }),
                },
              ]}
            >
              <ScrollView
                style={styles.dropdownScroll}
                nestedScrollEnabled={true}
                showsVerticalScrollIndicator={true}
              >
                {slots.length === 0 ? (
                  <View style={styles.dropdownEmpty}>
                    <Text style={styles.dropdownEmptyText}>No slots available for this date.</Text>
                  </View>
                ) : (
                  slots.map((slot) => {
                    const activeSession = slot.active_session_name || slot.booked_session_name;
                    const isSelected = startTime === slot.start_time;
                    const slotSoloBlocked = isSoloPractice && (slot.current_participants || 0) > 0;
                    const slotJamOccupied = isJamSession && ((slot.current_participants || 0) > 0 || !slot.is_available);
                    const slotRecOccupied = isRecordingSession && ((slot.current_participants || 0) > 0 || !slot.is_available);
                    const slotMeetingOccupied = isMeetingSession && ((slot.current_participants || 0) > 0 || !slot.is_available);
                    const slotFullBandBlocked = isFullBandA && ((slot.current_participants || 0) > 0 || !slot.is_available);
                    const isBlocked =
                      !slot.is_available ||
                      slotSoloBlocked ||
                      slotJamOccupied ||
                      slotRecOccupied ||
                      slotMeetingOccupied ||
                      slotFullBandBlocked;

                    const badgeText = (() => {
                      if (slotSoloBlocked) return 'COLLAB ACTIVE (NO SOLO)';
                      if (slotFullBandBlocked) return 'OCCUPIED (EMPTY ROOM REQ)';
                      if (slotJamOccupied) return 'RESERVED (JAM)';
                      if (slotRecOccupied) return 'RESERVED (RECORDING)';
                      if (slotMeetingOccupied) return 'RESERVED';
                      if (!slot.is_available) {
                        if (activeSession?.toUpperCase().includes('FULL BAND') || slot.status?.toUpperCase().includes('FULL BAND')) return 'RESERVED (FULL BAND)';
                        if (activeSession?.toUpperCase().includes('JAM') || slot.status?.toUpperCase().includes('JAM')) return 'RESERVED (JAM)';
                        if (activeSession?.toUpperCase().includes('RECORDING') || slot.status?.toUpperCase().includes('RECORDING')) return 'RESERVED (RECORDING)';
                        if (activeSession) return `RESERVED (${activeSession.toUpperCase()})`;
                        if (slot.status?.includes('Reserved')) return slot.status.toUpperCase();
                        if (slot.status?.includes('Full')) return 'FULL';
                        return slot.status?.toUpperCase() || 'RESERVED';
                      }
                      if (isSelected) return '✓ SELECTED';
                      if (isFullBandA) return 'AVAILABLE (EMPTY ROOM)';
                      if (isJamSession || isRecordingSession || isMeetingSession) return 'AVAILABLE';
                      if ((slot.current_participants || 0) > 0) return `${slot.current_participants}/${slot.max_participants || participantLimit} JOINABLE`;
                      return 'AVAILABLE';
                    })();

                    return (
                      <TouchableOpacity
                        key={slot.start_time}
                        style={[
                          styles.dropdownItem,
                          isSelected && styles.dropdownItemSelected,
                          isBlocked && styles.dropdownItemReserved,
                        ]}
                        activeOpacity={isBlocked ? 0.9 : 0.6}
                        accessibilityRole="menuitem"
                        accessibilityLabel={`${slot.label}, ${badgeText}`}
                        accessibilityState={{ selected: isSelected, disabled: isBlocked }}
                        onPress={() => {
                          if (slotSoloBlocked) {
                            onNotice('SOLO PRACTICE EXCLUSIVITY', 'Solo practice requires an empty room. This slot already has collaborative musicians.', 'warning');
                            return;
                          }
                          if (slotFullBandBlocked || (isFullBandA && ((slot.current_participants || 0) > 0 || !slot.is_available))) {
                            onNotice('FULL BAND EXCLUSIVITY', 'Full band rehearsal reserves the entire room. This slot is already occupied. Please select an empty available slot.', 'warning');
                            return;
                          }
                          if (slotJamOccupied || (isJamSession && !slot.is_available)) {
                            onNotice('JAM SESSION RESERVED', 'This slot is already reserved for a private jam session. Please select an empty slot.', 'warning');
                            return;
                          }
                          if (slotRecOccupied || (isRecordingSession && (!slot.is_available || (slot.current_participants || 0) > 0))) {
                            onNotice('RECORDING STUDIO ISOLATION', 'Recording sessions require complete room isolation. Please select an empty available slot.', 'warning');
                            return;
                          }
                          if (slotMeetingOccupied || (isMeetingSession && (!slot.is_available || (slot.current_participants || 0) > 0))) {
                            onNotice('MEETING ROOM OCCUPIED', 'Meeting sessions require a private room. Please select an empty available slot.', 'warning');
                            return;
                          }
                          if (!slot.is_available) {
                            if (activeSession?.toUpperCase().includes('FULL BAND') || slot.status?.toUpperCase().includes('FULL BAND')) {
                              onNotice('FULL BAND RESERVED', `The ${slot.label} slot is reserved for Full Band Rehearsal and cannot be joined.`, 'warning');
                              return;
                            }
                            if (activeSession?.toUpperCase().includes('JAM') || slot.status?.toUpperCase().includes('JAM')) {
                              onNotice('JAM SESSION RESERVED', `The ${slot.label} slot is reserved by a Jam Session. While in ${selectedSessionName}'s collaborative practice, you cannot join it.`, 'warning');
                              return;
                            }
                            if (activeSession?.toUpperCase().includes('RECORDING') || slot.status?.toUpperCase().includes('RECORDING')) {
                              onNotice('RECORDING RESERVED', `The ${slot.label} slot is reserved by a Recording Session with complete studio isolation.`, 'warning');
                              return;
                            }
                            onNotice('SLOT UNAVAILABLE', `The ${slot.label} slot is ${slot.status}. Please select an available slot.`, 'warning');
                            return;
                          }
                          onSelectDateTime(bookingDate, slot.start_time);
                          onToggleDropdown();
                        }}
                      >
                        <View style={styles.dropdownItemLeft}>
                          <Text
                            style={[
                              styles.dropdownItemText,
                              isSelected && styles.dropdownItemTextSelected,
                              isBlocked && styles.dropdownItemTextReserved,
                            ]}
                          >
                            {slot.label}
                          </Text>

                          <View style={styles.slotActiveSessionRow}>
                            <Text
                              style={[
                                styles.slotActiveSessionText,
                                activeSession ? styles.slotActiveSessionTextActive : styles.slotActiveSessionTextOpen,
                              ]}
                            >
                              {activeSession ? `● ACTIVE: ${activeSession.toUpperCase()}` : '○ AVAILABLE'}
                            </Text>
                          </View>

                          {slot.instruments_summary && slot.instruments_summary.length > 0 && (
                            <Text style={styles.dropdownSlotInstruments}>
                              🎷 {slot.instruments_summary.join(', ')} ({slot.current_participants}/{slot.max_participants || participantLimit})
                            </Text>
                          )}
                        </View>

                        <View
                          style={[
                            styles.dropdownBadge,
                            isBlocked
                              ? styles.dropdownBadgeReserved
                              : isSelected
                              ? styles.dropdownBadgeSelected
                              : styles.dropdownBadgeAvailable,
                          ]}
                        >
                          <Text
                            style={[
                              styles.dropdownBadgeText,
                              isBlocked
                                ? styles.dropdownBadgeTextReserved
                                : isSelected
                                ? styles.dropdownBadgeTextSelected
                                : styles.dropdownBadgeTextAvailable,
                            ]}
                          >
                            {badgeText}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })
                )}
              </ScrollView>
            </Animated.View>
          )}
        </View>

        <Text style={styles.timeSlotHelper}>Operating hours: 6:00 AM – 11:00 PM daily</Text>
      </View>

      {/* Dynamic People Playing (Participants in Slot) */}
      <View style={styles.formGroup}>
        <Text style={styles.fieldLabel}>
          {isMeetingSession
            ? 'PEOPLE IN MEETING:'
            : isFullBandA
            ? 'BAND MEMBERS:'
            : 'PEOPLE PLAYING:'}
        </Text>

        {isMeetingSession || isFullBandA ? (
          <View style={[styles.autoPeopleBox, isReserved && styles.autoPeopleBoxReserved]}>
            <View style={styles.meetingInputRow}>
              <View style={styles.meetingInputCol}>
                <Text style={[styles.autoPeopleVal, isReserved && styles.autoPeopleValReserved]}>
                  {isReserved
                    ? 'RESERVED (SLOT OCCUPIED)'
                    : isFullBandA
                    ? `${participantCount || 0} ${participantCount === 1 ? 'MEMBER' : 'MEMBERS'} IN BAND`
                    : `${participantCount || 0} ${participantCount === 1 ? 'PERSON' : 'PEOPLE'} ATTENDING`}
                </Text>
                {isReserved && (
                  <Text style={styles.autoPeopleSub}>
                    {isFullBandA
                      ? '⚠️ Slot already has active musicians or is reserved.'
                      : '⚠️ Slot is already booked for another session.'}
                  </Text>
                )}
              </View>

              {!isReserved && (
                <View style={styles.meetingSmallInputWrap}>
                  <TextInput
                    style={styles.meetingSmallInput}
                    value={participantCount ? String(participantCount) : ''}
                    onChangeText={(text) => {
                      const digits = text.replace(/[^0-9]/g, '');
                      if (digits === '') {
                        onParticipantCountChange(0);
                      } else {
                        const val = parseInt(digits, 10);
                        onParticipantCountChange(Math.min(effectiveParticipantLimit, Math.max(1, val)));
                      }
                    }}
                    placeholder={isFullBandA ? '6' : '5'}
                    placeholderTextColor="#666666"
                    keyboardType="number-pad"
                    maxLength={2}
                    accessibilityLabel={isFullBandA ? 'Number of band members' : 'Number of meeting participants'}
                  />
                  <Text style={styles.meetingInputLimitTag}>/ {effectiveParticipantLimit} MAX</Text>
                </View>
              )}
            </View>
          </View>
        ) : (
          <View style={[styles.autoPeopleBox, isReserved && styles.autoPeopleBoxReserved]}>
            <View style={styles.autoPeopleRow}>
              <Text style={[styles.autoPeopleVal, isReserved && styles.autoPeopleValReserved]}>
                {isRecordingSolo
                  ? isReserved
                    ? 'RESERVED (SLOT OCCUPIED)'
                    : '1 MUSICIAN (SOLO RECORDING)'
                  : isRecordingGroup
                  ? isReserved
                    ? 'RESERVED (SLOT OCCUPIED)'
                    : `${totalInstrumentsCount} MUSICIANS (${totalInstrumentsCount}/4 INSTRUMENTS TO RECORD)`
                  : isSoloPractice
                  ? '1 PERSON (SOLO)'
                  : isJamSession
                  ? isReserved
                    ? 'RESERVED (JAM SESSION ALREADY BOOKED)'
                    : `${totalInstrumentsCount} MUSICIANS (${totalInstrumentsCount}/8 INSTRUMENTS)`
                  : isReserved
                  ? selectedSlot?.booked_session_name?.toUpperCase().includes('JAM') || selectedSlot?.status?.toUpperCase().includes('JAM')
                    ? 'RESERVED (JAM SESSION)'
                    : selectedSlot?.booked_session_name?.toUpperCase().includes('RECORDING') || selectedSlot?.status?.toUpperCase().includes('RECORDING')
                    ? 'RESERVED (RECORDING SESSION)'
                    : `${existingParticipants}/${maxCapacity} FULL (RESERVED)`
                  : existingParticipants === 0
                  ? `0 IN SLOT (+1 YOU → 1/${maxCapacity})`
                  : `${existingParticipants} IN SLOT (+1 YOU → ${nextTotalParticipants}/${maxCapacity})`}
              </Text>
              <View style={[styles.autoTag, isReserved && styles.autoTagReserved]}>
                <Text style={[styles.autoTagText, isReserved && styles.autoTagTextReserved]}>
                  {isReserved
                    ? selectedSlot?.booked_session_name?.toUpperCase().includes('JAM') || selectedSlot?.status?.toUpperCase().includes('JAM') || isJamSession
                      ? 'JAM RESERVED'
                      : selectedSlot?.booked_session_name?.toUpperCase().includes('RECORDING') || selectedSlot?.status?.toUpperCase().includes('RECORDING') || isRecordingSession
                      ? 'RECORDING RESERVED'
                      : 'RESERVED'
                    : isRecordingSolo
                    ? 'SOLO RECORDING'
                    : isRecordingGroup
                    ? `${totalInstrumentsCount}/4 RECORDING`
                    : isSoloPractice
                    ? 'SOLO'
                    : isJamSession
                    ? `${totalInstrumentsCount}/8 JAM PLAYERS`
                    : `${existingParticipants}/${maxCapacity} ACTIVE`}
                </Text>
              </View>
            </View>
            {(() => {
              if ((!isSessionA && !isSessionB) || isFullBandA) {
                return null;
              }
              if (isSoloPractice) {
                const soloSub = isSlotSoloBlocked
                  ? '⚠️ Slot already in use. Solo practice requires an empty room.'
                  : 'Private room reserved exclusively for you.';
                return <Text style={styles.autoPeopleSub}>{soloSub}</Text>;
              }
              if (isReserved) {
                return <Text style={styles.autoPeopleSub}>Slot is at full capacity.</Text>;
              }
              const statusText =
                existingParticipants === 0
                  ? 'Slot is currently empty.'
                  : `${existingParticipants} active ${existingParticipants === 1 ? 'musician' : 'musicians'}${
                      selectedSlot?.instruments_summary?.length ? ` (${selectedSlot.instruments_summary.join(', ')})` : ''
                    } in slot.`;
              return <Text style={styles.autoPeopleSub}>{statusText}</Text>;
            })()}
          </View>
        )}
      </View>
    </View>
  );
};
