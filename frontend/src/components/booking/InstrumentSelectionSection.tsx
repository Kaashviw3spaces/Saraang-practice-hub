import React from 'react';
import { View, Text, ScrollView, TextInput } from 'react-native';
import { Instrument } from '../../api/client';
import { AnimatedPressable } from '../AnimatedPressable';
import { RockTextureOverlay } from '../RockTextureOverlay';
import { getFreqColor } from './wizardHelpers';
import { bookingWizardStyles as styles } from './bookingWizardStyles';

interface InstrumentSelectionSectionProps {
  isMeetingSession: boolean;
  isFullBandA: boolean;
  isJamSession: boolean;
  isRecordingGroup: boolean;
  isRecordingSolo: boolean;
  isSessionA: boolean;
  isSessionB: boolean;
  isSoloPractice: boolean;
  meetingContext: string;
  onMeetingContextChange: (val: string) => void;
  allowedInstruments: Instrument[];
  selectedInstruments: Record<number, number>;
  totalInstrumentsCount: number;
  onSetQuantity: (instrumentId: number, qty: number) => void;
  onNotice: (title: string, message: string, type?: 'warning' | 'alert' | 'info') => void;
}

interface MultiInstrumentCarouselProps {
  bannerLabel: string;
  policyTitle: string;
  policyText: string;
  maxCount: number;
  totalCount: number;
  allowedInstruments: Instrument[];
  selectedInstruments: Record<number, number>;
  onSetQuantity: (instrumentId: number, qty: number) => void;
  limitMessage: string;
  onNotice: (title: string, message: string, type?: 'warning' | 'alert' | 'info') => void;
}

const MultiInstrumentCarousel: React.FC<MultiInstrumentCarouselProps> = ({
  bannerLabel,
  policyTitle,
  policyText,
  maxCount,
  totalCount,
  allowedInstruments,
  selectedInstruments,
  onSetQuantity,
  limitMessage,
  onNotice,
}) => (
  <View style={styles.formGroup}>
    <Text style={styles.fieldLabel}>ONE USER BOOKS FOR ALL:</Text>

    <View style={styles.policyCard}>
      <RockTextureOverlay pattern="mesh" opacity={0.06} />
      <Text style={styles.policyTitle}>{policyTitle}</Text>
      <Text style={styles.policyText}>{policyText}</Text>
    </View>

    <View style={styles.jamCounterBanner}>
      <View style={styles.jamCounterLeft}>
        <Text style={styles.jamCounterLabel}>{bannerLabel}</Text>
        <Text style={styles.jamCounterValue}>
          {totalCount} / {maxCount} MAX
        </Text>
      </View>
      <View style={[styles.jamCounterBadge, totalCount === maxCount && styles.jamCounterBadgeFull]}>
        <Text style={styles.jamCounterBadgeText}>
          {totalCount === 0
            ? 'SELECT INSTRUMENTS'
            : totalCount === maxCount
            ? `MAX ${maxCount} REACHED`
            : `${maxCount - totalCount} SPOTS REMAINING`}
        </Text>
      </View>
    </View>

    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      decelerationRate="fast"
      snapToInterval={262}
      contentContainerStyle={styles.horizontalCarouselContent}
    >
      {allowedInstruments.map((inst) => {
        const qty = selectedInstruments[inst.id] || 0;
        const isSelected = qty > 0;
        const canAdd = totalCount < maxCount;
        const freqColor = getFreqColor(inst.frequency_band);

        return (
          <View
            key={inst.id}
            style={[styles.jamInstrumentCard, isSelected && styles.jamInstrumentCardSelected]}
          >
            <RockTextureOverlay pattern="mesh" opacity={isSelected ? 0.08 : 0.03} />
            <View style={styles.jamInstrumentHeader}>
              <Text style={[styles.jamInstrumentName, isSelected && styles.jamInstrumentNameSelected]}>
                {inst.name.toUpperCase()}
              </Text>
              {isSelected && (
                <View style={styles.selectedCheckBadge}>
                  <Text style={styles.selectedCheckText}>✓</Text>
                </View>
              )}
            </View>
            <View style={styles.bandTagRow}>
              <View style={[styles.bandTagPill, { borderColor: freqColor.border, backgroundColor: freqColor.bg }]}>
                <Text style={[styles.bandTagPillText, { color: freqColor.text }]}>
                  {inst.frequency_band?.toUpperCase() || 'MID'} FREQ
                </Text>
              </View>
              <Text style={styles.soloCategoryText}>{inst.category?.toUpperCase() || 'GEAR'}</Text>
            </View>

            <View style={styles.jamStepperRow}>
              <AnimatedPressable
                style={[styles.jamStepBtn, qty === 0 && styles.jamStepBtnDisabled]}
                disabled={qty === 0}
                onPress={() => onSetQuantity(inst.id, Math.max(0, qty - 1))}
                scaleTo={0.88}
                accessibilityRole="button"
                accessibilityLabel={`Decrease ${inst.name} quantity`}
                accessibilityState={{ disabled: qty === 0 }}
              >
                <Text style={[styles.jamStepBtnText, qty === 0 && styles.jamStepBtnTextDisabled]}>−</Text>
              </AnimatedPressable>

              <View style={[styles.jamQtyBox, isSelected && styles.jamQtyBoxSelected]}>
                <Text style={[styles.jamQtyText, isSelected && styles.jamQtyTextSelected]}>{qty}</Text>
              </View>

              <AnimatedPressable
                style={[styles.jamStepBtn, !canAdd && styles.jamStepBtnDisabled]}
                disabled={!canAdd}
                onPress={() => {
                  if (canAdd) {
                    onSetQuantity(inst.id, qty + 1);
                  } else {
                    onNotice('CONSTRAINT LIMIT', limitMessage, 'warning');
                  }
                }}
                scaleTo={0.88}
                accessibilityRole="button"
                accessibilityLabel={`Increase ${inst.name} quantity`}
                accessibilityState={{ disabled: !canAdd }}
              >
                <Text style={[styles.jamStepBtnText, !canAdd && styles.jamStepBtnTextDisabled]}>+</Text>
              </AnimatedPressable>
            </View>

            {isSelected && (
              <View style={styles.selectedStatusStrip}>
                <Text style={styles.selectedStatusStripText}>● {qty} IN RIG</Text>
              </View>
            )}
          </View>
        );
      })}
    </ScrollView>
  </View>
);

export const InstrumentSelectionSection: React.FC<InstrumentSelectionSectionProps> = ({
  isMeetingSession,
  isFullBandA,
  isJamSession,
  isRecordingGroup,
  isRecordingSolo,
  isSessionA,
  isSessionB,
  isSoloPractice,
  meetingContext,
  onMeetingContextChange,
  allowedInstruments,
  selectedInstruments,
  totalInstrumentsCount,
  onSetQuantity,
  onNotice,
}) => {
  if (isMeetingSession) {
    return (
      <View style={styles.meetingConfigBox}>
        <View style={styles.policyCard}>
          <RockTextureOverlay pattern="mesh" opacity={0.06} />
          <Text style={styles.policyTitle}>📋 MEETING SESSION</Text>
          <Text style={styles.policyText}>
            Private room for club meetings, setlists, and production planning. No instruments required.
          </Text>
        </View>

        <View style={styles.meetingContextCard}>
          <RockTextureOverlay pattern="mesh" opacity={0.06} />
          <Text style={styles.fieldLabel}>MEETING CONTEXT / AGENDA (TYPE IT):</Text>
          <TextInput
            style={styles.meetingContextInput}
            value={meetingContext}
            onChangeText={onMeetingContextChange}
            placeholder="e.g. Setlist curation, tour planning, album launch..."
            placeholderTextColor="#666666"
            maxLength={150}
            accessibilityLabel="Meeting context or agenda"
          />
          <Text style={styles.meetingContextHelper}>
            Type meeting purpose or topic. This will be displayed on your pass as CONTEXT.
          </Text>
        </View>
      </View>
    );
  }

  if (isFullBandA) {
    return (
      <View style={styles.formGroup}>
        <View style={styles.policyCard}>
          <RockTextureOverlay pattern="mesh" opacity={0.06} />
          <Text style={styles.policyTitle}>🥁 FULL BAND REHEARSAL</Text>
          <Text style={styles.policyText}>
            Private, locked room reserved exclusively for your band. No outside bookings allowed.
          </Text>
        </View>
      </View>
    );
  }

  if (isJamSession) {
    return (
      <MultiInstrumentCarousel
        bannerLabel="PEOPLE PLAYING / INSTRUMENTS:"
        policyTitle="🥁 JAM SESSION"
        policyText="One user books gear for the entire group. Room is locked exclusively for your jam."
        maxCount={8}
        totalCount={totalInstrumentsCount}
        allowedInstruments={allowedInstruments}
        selectedInstruments={selectedInstruments}
        onSetQuantity={onSetQuantity}
        limitMessage="Constraint For Jam Session Max: 8 musicians/instruments."
        onNotice={onNotice}
      />
    );
  }

  if (isRecordingGroup) {
    return (
      <MultiInstrumentCarousel
        bannerLabel="RECORDING MUSICIANS / INSTRUMENTS:"
        policyTitle="🎙️ GROUP RECORDING"
        policyText="Private room booking for multi-instrument recording. One user books for all."
        maxCount={4}
        totalCount={totalInstrumentsCount}
        allowedInstruments={allowedInstruments}
        selectedInstruments={selectedInstruments}
        onSetQuantity={onSetQuantity}
        limitMessage="Constraint For Recording Session Max: 4 musicians/instruments."
        onNotice={onNotice}
      />
    );
  }

  return (
    <View style={styles.formGroup}>
      <Text style={styles.fieldLabel}>YOUR INSTRUMENT:</Text>

      {isRecordingSolo && (
        <View style={styles.policyCard}>
          <RockTextureOverlay pattern="mesh" opacity={0.06} />
          <Text style={styles.policyTitle}>🎙️ SOLO RECORDING</Text>
          <Text style={styles.policyText}>
            Private room booking for one musician with complete isolation. Select your instrument below.
          </Text>
        </View>
      )}

      {isSessionA && isSoloPractice && (
        <View style={styles.policyCard}>
          <RockTextureOverlay pattern="mesh" opacity={0.06} />
          <Text style={styles.policyTitle}>🎸 SOLO PRACTICE (SESSION A)</Text>
          <Text style={styles.policyText}>
            Private room reserved exclusively for solo drums or electric guitar.
          </Text>
        </View>
      )}

      {isSessionA && !isSoloPractice && (
        <View style={styles.policyCard}>
          <RockTextureOverlay pattern="mesh" opacity={0.06} />
          <Text style={styles.policyTitle}>⚡ COLLABORATIVE PRACTICE (SESSION A)</Text>
          <Text style={styles.policyText}>
            Shared session for electric guitar and drums.
          </Text>
        </View>
      )}

      {isSessionB && (
        <View style={styles.policyCard}>
          <RockTextureOverlay pattern="mesh" opacity={0.06} />
          <Text style={styles.policyTitle}>🎻 COLLABORATIVE PRACTICE (SESSION B)</Text>
          <Text style={styles.policyText}>
            Shared acoustic and low-gain session. Drums and electric guitar are prohibited.
          </Text>
        </View>
      )}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={242}
        contentContainerStyle={styles.horizontalCarouselContent}
      >
        {allowedInstruments.map((inst) => {
          const isSelected = (selectedInstruments[inst.id] || 0) === 1;
          const freqColor = getFreqColor(inst.frequency_band);
          return (
            <AnimatedPressable
              key={inst.id}
              style={[styles.soloInstrumentCard, isSelected && styles.soloInstrumentCardSelected]}
              scaleTo={0.96}
              accessibilityRole="radio"
              accessibilityLabel={`${inst.name}, ${inst.frequency_band || 'Mid'} frequency`}
              accessibilityState={{ selected: isSelected }}
              onPress={() => {
                allowedInstruments.forEach((other) => {
                  onSetQuantity(other.id, other.id === inst.id ? 1 : 0);
                });
              }}
            >
              <RockTextureOverlay pattern="mesh" opacity={isSelected ? 0.08 : 0.03} />
              <View style={styles.soloCardHeader}>
                <Text style={[styles.soloInstrumentName, isSelected && styles.soloInstrumentNameSelected]}>
                  {inst.name.toUpperCase()}
                </Text>
                {isSelected ? (
                  <View style={styles.selectedCheckBadge}>
                    <Text style={styles.selectedCheckText}>✓</Text>
                  </View>
                ) : (
                  <View style={styles.unselectedRadioCircle} />
                )}
              </View>
              <View style={styles.bandTagRow}>
                <View style={[styles.bandTagPill, { borderColor: freqColor.border, backgroundColor: freqColor.bg }]}>
                  <Text style={[styles.bandTagPillText, { color: freqColor.text }]}>
                    {inst.frequency_band?.toUpperCase() || 'MID'} FREQ
                  </Text>
                </View>
                <Text style={styles.soloCategoryText}>{inst.category?.toUpperCase() || 'GEAR'}</Text>
              </View>
              {isSelected && (
                <View style={styles.selectedStatusStrip}>
                  <Text style={styles.selectedStatusStripText}>● RIG ARMED</Text>
                </View>
              )}
            </AnimatedPressable>
          );
        })}
      </ScrollView>
    </View>
  );
};
