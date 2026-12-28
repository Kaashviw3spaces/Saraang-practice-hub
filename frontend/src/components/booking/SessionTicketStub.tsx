import React from 'react';
import { View, Text, Image, Platform, StyleSheet } from 'react-native';
import Svg, { Rect, Line, Circle } from 'react-native-svg';
import { RockTextureOverlay } from '../RockTextureOverlay';
import { SessionBandTag } from './wizardHelpers';
import { bookingWizardStyles as styles } from './bookingWizardStyles';

interface SessionTicketStubProps {
  sessionName: string;
  effectiveParticipantLimit: number;
  bandMeta: SessionBandTag;
}

export const SessionTicketStub: React.FC<SessionTicketStubProps> = ({
  sessionName,
  effectiveParticipantLimit,
  bandMeta,
}) => {
  return (
    <View style={styles.selectedTicketCard}>
      {/* Semi-circular Ticket Punch Notches on Perforation Ends */}
      <View style={[styles.selectedPunchNotch, styles.selectedNotchTopLeft]} />
      <View style={[styles.selectedPunchNotch, styles.selectedNotchBottomLeft]} />

      {/* Left Perforated Tear-off Stub */}
      <View style={styles.selectedLeftTearStub}>
        <View style={styles.selectedBarcodeWrap}>
          <Svg width="22" height="70" viewBox="0 0 22 75">
            <Rect x="0" y="0" width="3" height="75" fill="#000000" />
            <Rect x="4" y="0" width="1" height="75" fill="#000000" />
            <Rect x="6" y="0" width="2" height="75" fill="#000000" />
            <Rect x="9" y="0" width="1" height="75" fill="#000000" />
            <Rect x="12" y="0" width="2" height="75" fill="#000000" />
            <Rect x="15" y="0" width="1" height="75" fill="#000000" />
            <Rect x="17" y="0" width="3" height="75" fill="#000000" />
            <Rect x="21" y="0" width="1" height="75" fill="#000000" />
          </Svg>
        </View>
        <Text style={styles.selectedStubPassText}>PASS</Text>
      </View>

      {/* Perforated Dashed Tear Line */}
      <View style={styles.selectedPerforationLine} />

      {/* Main Ticket Surface (Warm Aged Zine Paper) */}
      <View style={styles.selectedTicketMain}>
        {bandMeta.watermark && (
          <View style={styles.selectedBandPhotoCutoutWrap}>
            <Image
              source={bandMeta.watermark}
              style={[
                styles.selectedBandSilhouettePhoto,
                Platform.select({
                  web: {
                    filter: 'grayscale(100%) contrast(290%) brightness(1.03)',
                    mixBlendMode: 'multiply',
                  } as any,
                }),
              ]}
              resizeMode="cover"
            />
          </View>
        )}

        {/* Slanted Gritty Grainy Rubber Stamp Watermark: "APPROVED" */}
        <View style={styles.approvedWatermarkBox} pointerEvents="none">
          <View style={styles.approvedStampFrameOuter}>
            <View style={styles.approvedStampFrameInner}>
              <Text style={styles.approvedStampWord}>APPROVED</Text>
            </View>
          </View>
          <Svg
            width="215"
            height="52"
            viewBox="0 0 215 52"
            style={StyleSheet.absoluteFillObject}
            pointerEvents="none"
          >
            <Line x1="12" y1="14" x2="85" y2="14" stroke="#DDD7C9" strokeWidth="1.2" strokeDasharray="3, 8, 2, 6" />
            <Line x1="50" y1="27" x2="200" y2="27" stroke="#DDD7C9" strokeWidth="1.4" strokeDasharray="4, 12, 1, 9, 3" />
            <Line x1="18" y1="39" x2="155" y2="39" stroke="#DDD7C9" strokeWidth="1.1" strokeDasharray="2, 10, 3, 7" />
            <Line x1="95" y1="18" x2="205" y2="18" stroke="#DDD7C9" strokeWidth="1.1" strokeDasharray="5, 14, 2, 8" />
            <Circle cx="8" cy="8" r="0.8" fill="#8B1E22" />
            <Circle cx="206" cy="12" r="0.9" fill="#8B1E22" />
            <Circle cx="5" cy="32" r="0.7" fill="#8B1E22" />
            <Circle cx="208" cy="42" r="0.8" fill="#8B1E22" />
            <Circle cx="108" cy="4" r="0.6" fill="#8B1E22" />
            <Circle cx="165" cy="48" r="0.7" fill="#8B1E22" />
            <Circle cx="24" cy="46" r="0.9" fill="#8B1E22" />
          </Svg>
        </View>

        <View style={styles.selectedTicketHeader}>
          <View style={styles.rackLiveDotRow}>
            <View style={styles.rackLiveDot} />
            <Text style={styles.pillLabel}>SELECTED SOUND ROOM:</Text>
          </View>
          <Text style={styles.selectedSessionTitle}>{sessionName.toUpperCase()}</Text>
          <Text style={styles.rackSessionMeta}>
            CAPACITY // UP TO {effectiveParticipantLimit} MUSICIANS
          </Text>
        </View>

        <View style={styles.selectedRubberStampBox}>
          <Text style={styles.selectedStampText}>⚡ AMPS WARMED</Text>
        </View>
      </View>

      <RockTextureOverlay pattern="paperGrain" opacity={0.35} style={styles.paperTextureOverlay} />
    </View>
  );
};
