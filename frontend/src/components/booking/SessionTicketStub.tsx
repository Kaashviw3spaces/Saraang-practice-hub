import React from 'react';
import { View, Text, Image, Platform, StyleSheet } from 'react-native';
import Svg, { Rect, Line, Circle } from 'react-native-svg';
import { RockTextureOverlay } from '../RockTextureOverlay';
import { LightningSvg } from '../LightningSvg';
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
          <Svg width="28" height="46" viewBox="0 0 28 46">
            <Rect x="0" y="2" width="28" height="3" fill="#000000" />
            <Rect x="0" y="7" width="28" height="1.2" fill="#000000" />
            <Rect x="0" y="11" width="28" height="3.5" fill="#000000" />
            <Rect x="0" y="17" width="28" height="1.5" fill="#000000" />
            <Rect x="0" y="21" width="28" height="2.5" fill="#000000" />
            <Rect x="0" y="26" width="28" height="1.2" fill="#000000" />
            <Rect x="0" y="30" width="28" height="4" fill="#000000" />
            <Rect x="0" y="36" width="28" height="1.5" fill="#000000" />
            <Rect x="0" y="40" width="28" height="2.5" fill="#000000" />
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
              style={styles.selectedBandSilhouettePhoto}
              resizeMode="cover"
            />
          </View>
        )}

        {/* Slanted Gritty Grainy Rubber Stamp Watermark: "APPROVED" */}
        <View style={styles.approvedWatermarkBox} pointerEvents="none">
          <View style={styles.approvedStampFrameOuter}>
            <View style={styles.approvedStampFrameInner}>
              <Text style={styles.approvedStampWord} numberOfLines={1}>APPROVED</Text>
            </View>
          </View>
          <Svg
            width="165"
            height="42"
            viewBox="0 0 165 42"
            style={StyleSheet.absoluteFillObject}
            pointerEvents="none"
          >
            <Line x1="10" y1="11" x2="72" y2="11" stroke="#DDD7C9" strokeWidth="1.2" strokeDasharray="3, 8, 2, 6" />
            <Line x1="38" y1="22" x2="152" y2="22" stroke="#DDD7C9" strokeWidth="1.4" strokeDasharray="4, 12, 1, 9, 3" />
            <Line x1="14" y1="32" x2="128" y2="32" stroke="#DDD7C9" strokeWidth="1.1" strokeDasharray="2, 10, 3, 7" />
            <Circle cx="8" cy="7" r="0.8" fill="#8B1E22" />
            <Circle cx="156" cy="10" r="0.9" fill="#8B1E22" />
            <Circle cx="6" cy="27" r="0.7" fill="#8B1E22" />
            <Circle cx="158" cy="34" r="0.8" fill="#8B1E22" />
          </Svg>
        </View>

        <View style={styles.selectedTicketHeader}>
          <View style={styles.rackLiveDotRow}>
            <View style={styles.rackLiveDot} />
            <Text style={styles.pillLabel}>SELECTED SOUND ROOM:</Text>
          </View>
          <Text
            style={styles.selectedSessionTitle}
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
          >
            {sessionName.toUpperCase()}
          </Text>
          <Text style={styles.rackSessionMeta}>
            CAPACITY // UP TO {effectiveParticipantLimit} MUSICIANS
          </Text>
        </View>

        <View style={styles.selectedRubberStampBox}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <LightningSvg color="#121212" size={9} style={{ marginRight: 4 }} />
            <Text style={styles.selectedStampText}>AMPS WARMED</Text>
          </View>
        </View>
      </View>

      <RockTextureOverlay pattern="paperGrain" opacity={0.35} style={styles.paperTextureOverlay} />
    </View>
  );
};
