import React, { useRef, useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Platform,
  Animated,
  Image,
  Pressable,
  Easing,
} from 'react-native';
import { LiveSession } from '../api/client';
import Svg, { Rect } from 'react-native-svg';
import { RockTextureOverlay } from './RockTextureOverlay';
import { LightningSvg } from './LightningSvg';

interface LiveSessionCardProps {
  session: LiveSession;
  onBookSession: (session: LiveSession) => void;
}

// Compact Barcode Graphic designed cleanly for the narrow vertical left stub
const TicketBarcodeSvg: React.FC = () => {
  return (
    <View style={styles.barcodeWrap}>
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
  );
};

export const LiveSessionCard: React.FC<LiveSessionCardProps> = ({ session, onBookSession }) => {
  const hoverAnim = useRef(new Animated.Value(0)).current;
  const stampPulseAnim = useRef(new Animated.Value(1)).current;
  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    // Subtle breathing pulse for live room status stamp
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(stampPulseAnim, {
          toValue: 1.035,
          duration: 1200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: false,
        }),
        Animated.timing(stampPulseAnim, {
          toValue: 1.0,
          duration: 1200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: false,
        }),
      ])
    );
    pulseLoop.start();
    return () => pulseLoop.stop();
  }, [stampPulseAnim]);

  const handlePressIn = () => {
    Animated.spring(hoverAnim, {
      toValue: 1,
      friction: 5,
      tension: 100,
      useNativeDriver: false,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(hoverAnim, {
      toValue: 0,
      friction: 6,
      tension: 80,
      useNativeDriver: false,
    }).start();
  };

  const cardRotate = hoverAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '0.6deg'],
  });

  const cardTranslateY = hoverAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -3],
  });

  const getSessionDescription = (name: string): string => {
    const n = (name || '').toUpperCase();
    if (n.includes('SESSION A')) {
      return 'Full band rehearsals, solo drums or electric guitar, collaborative jams.';
    }
    if (n.includes('SESSION B')) {
      return 'Acoustic & low-gain focus. Acoustic\nguitar, keys, vocals, bass.';
    }
    if (n.includes('JAM SESSION')) {
      return 'Multi-instrument open jams and collaborative live rehearsals.';
    }
    if (n.includes('RECORDING')) {
      return 'Strict lockdown session. Noise isolation & frequency clash prevention.';
    }
    if (n.includes('MEETING')) {
      return 'Band meetings, setlist curation, production planning. No instruments needed.';
    }
    return 'Standard rehearsal session.';
  };

  const getSessionBandTag = (name: string) => {
    const n = (name || '').toUpperCase();
    if (n.includes('SESSION A')) {
      return {
        label: 'AC/DC // CUSTOM TUBE STACK',
        serial: 'SN-0826-A',
        watermark: require('../../assets/band6.jpg'),
      };
    }
    if (n.includes('SESSION B')) {
      return {
        label: 'THE BEATLES // ABBEY ROAD',
        serial: 'SN-1969-B',
        watermark: require('../../assets/sebs_clean.png'),
      };
    }
    if (n.includes('JAM SESSION')) {
      return {
        label: 'ARENA ROCK // LIVE ENSEMBLE',
        serial: 'SN-9021-JAM',
        watermark: require('../../assets/band4.jpg'),
      };
    }
    if (n.includes('RECORDING')) {
      return {
        label: 'METALLICA // RIDE THE LIGHTNING',
        serial: 'SN-1984-REC',
        watermark: require('../../assets/band3.jpg'),
      };
    }
    return {
      label: 'BACKSTAGE // SETLIST LOUNGE',
      serial: 'SN-2026-MTG',
      watermark: require('../../assets/band2.jpg'),
    };
  };

  const bandMeta = getSessionBandTag(session.name);

  return (
    <Animated.View
      style={[
        styles.ticketCard,
        {
          transform: [
            { translateY: cardTranslateY },
            { rotate: cardRotate },
          ],
        },
      ]}
    >
      {/* Semi-circular Ticket Punch Notches on Perforation Ends */}
      <View style={[styles.punchNotch, styles.notchTopLeft]} />
      <View style={[styles.punchNotch, styles.notchBottomLeft]} />

      {/* Left Perforated Tear-off Stub */}
      <View style={styles.leftTearStub}>
        <TicketBarcodeSvg />
        <Text style={styles.stubPassText}>PASS</Text>
      </View>

      {/* Perforated Dashed Tear Line */}
      <View style={styles.perforationLine} />

      {/* Main Ticket Surface: Clean two-column flex layout so text & button NEVER overlap artwork */}
      <View style={styles.ticketMain}>
        <View style={styles.ticketContentCol}>
          <View style={styles.ticketHeader}>
            <Text
              style={styles.sessionTitle}
              numberOfLines={2}
              adjustsFontSizeToFit
              minimumFontScale={0.78}
            >
              {session.name.toUpperCase()}
            </Text>
            <Text style={styles.capacityMonospace}>
              CAPACITY // UP TO {session.participant_limit} MUSICIANS
            </Text>
          </View>

          <Text style={styles.descriptionText}>{getSessionDescription(session.name)}</Text>

          <Pressable
            onPress={() => onBookSession(session)}
            onPressIn={handlePressIn}
            onPressOut={handlePressOut}
            accessibilityRole="button"
            accessibilityLabel={`Book ${session.name}`}
            style={({ pressed }) => [
              styles.bookTicketBtn,
              pressed && styles.bookTicketBtnPressed,
            ]}
          >
            <Text
              style={styles.bookTicketBtnText}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              BOOK {session.name.toUpperCase()} →
            </Text>
          </Pressable>
        </View>

        {/* Right Monochrome Ticket-Toned Artwork Panel */}
        <View style={styles.bandPhotoCutoutWrap}>
          {bandMeta.watermark && (
            <Image
              source={bandMeta.watermark}
              style={styles.bandSilhouettePhoto}
              resizeMode="cover"
            />
          )}
        </View>

        {/* Diagonally Stamped Rubber Badge: always AMPS WARMED */}
        <Animated.View
          style={[
            styles.rubberStampBox,
            styles.stampAcidLime,
            {
              transform: [
                { rotate: '-8deg' },
                { scale: stampPulseAnim },
              ],
            },
          ]}
        >
          <View style={styles.stampRow}>
            <LightningSvg
              color="#121212"
              size={9}
              style={{ marginRight: 4 }}
            />
            <Text style={[styles.stampText, styles.stampTextLime]}>
              AMPS WARMED
            </Text>
          </View>
        </Animated.View>
      </View>

      {/* Very Slight Tactile Cardstock / Paper Texture Overlay */}
      <RockTextureOverlay pattern="paperGrain" opacity={0.35} style={styles.paperTextureOverlay} />
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  ticketCard: {
    backgroundColor: '#DDD7C9',
    borderWidth: 2.2,
    borderColor: '#000000',
    borderRadius: 2,
    marginBottom: 18,
    flexDirection: 'row',
    position: 'relative',
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 3, height: 3 },
    shadowOpacity: 0.85,
    shadowRadius: 0,
    elevation: 4,
  },
  leftTearStub: {
    width: 44,
    backgroundColor: '#D2CCBE',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    zIndex: 2,
  },
  barcodeWrap: {
    marginVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stubSerialText: {
    color: '#000000',
    fontSize: 7.5,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    letterSpacing: 1,
    marginTop: 18,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  stubPassText: {
    color: '#524C44',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 1.5,
    marginTop: 10,
  },
  perforationLine: {
    width: 0,
    borderRightWidth: 2,
    borderRightColor: '#000000',
    borderStyle: 'dashed',
  },
  punchNotch: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#121214',
    zIndex: 10,
    borderWidth: 1.8,
    borderColor: '#000000',
  },
  notchTopLeft: {
    top: -7,
    left: 37,
  },
  notchBottomLeft: {
    bottom: -7,
    left: 37,
  },
  ticketMain: {
    flex: 1,
    position: 'relative',
    backgroundColor: '#DDD7C9',
  },
  ticketContentCol: {
    paddingLeft: 13,
    paddingRight: '40%',
    paddingVertical: 14,
    justifyContent: 'space-between',
    zIndex: 2,
  },
  bandPhotoCutoutWrap: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    width: '38%',
    overflow: 'hidden',
    borderLeftWidth: 1.5,
    borderLeftColor: '#000000',
    backgroundColor: '#121214',
    zIndex: 2,
  },
  bandSilhouettePhoto: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
    opacity: 0.96,
  },
  ticketHeader: {
    marginBottom: 6,
    zIndex: 2,
  },
  dymoRigTag: {
    alignSelf: 'flex-start',
    backgroundColor: '#000000',
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginBottom: 4,
    borderWidth: 1,
    borderColor: '#222222',
  },
  dymoRigText: {
    color: '#EAE6DC',
    fontSize: 8.5,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    letterSpacing: 1.1,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  sessionTitle: {
    color: '#000000',
    fontSize: 22,
    letterSpacing: 0.6,
    fontFamily: Platform.select({
      web: '"Anton", "Impact", "Arial Black", sans-serif',
      default: 'Anton',
    }),
    lineHeight: 25,
  },
  capacityMonospace: {
    color: '#26221D',
    fontSize: 8.5,
    letterSpacing: 0.7,
    marginTop: 3,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  descriptionText: {
    color: '#12100E',
    fontSize: 10.5,
    fontWeight: '600',
    lineHeight: 14,
    marginBottom: 12,
    zIndex: 2,
  },
  rubberStampBox: {
    position: 'absolute',
    top: 10,
    right: 6,
    borderWidth: 1.6,
    borderRadius: 1,
    borderStyle: 'dashed',
    paddingHorizontal: 6,
    paddingVertical: 3,
    zIndex: 5,
    shadowColor: '#000000',
    shadowOffset: { width: 1, height: 1 },
    shadowOpacity: 0.25,
    shadowRadius: 1,
  },
  stampRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stampAcidLime: {
    backgroundColor: '#B0DA30',
    borderColor: '#121212',
  },
  stampText: {
    fontSize: 8.5,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    letterSpacing: 0.8,
    fontFamily: Platform.select({
      web: '"Space Mono", "JetBrains Mono", monospace',
      default: 'JetBrains Mono',
    }),
  },
  stampTextLime: {
    color: '#121212',
  },
  bookTicketBtn: {
    backgroundColor: '#0D0D10',
    borderWidth: 1.5,
    borderColor: '#000000',
    paddingVertical: 8,
    paddingHorizontal: 10,
    alignSelf: 'flex-start',
    maxWidth: '100%',
    shadowColor: '#000000',
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 0.85,
    shadowRadius: 0,
    elevation: 3,
    borderRadius: 2,
    zIndex: 6,
  },
  bookTicketBtnPressed: {
    transform: [{ translateX: 1.5 }, { translateY: 1.5 }],
    shadowOffset: { width: 0.5, height: 0.5 },
  },
  bookTicketBtnText: {
    color: '#EAE6DC',
    fontSize: 10,
    letterSpacing: 0.8,
    fontFamily: Platform.select({
      web: '"Oswald", "Space Mono", sans-serif',
      default: 'Oswald',
    }),
  },
  paperTextureOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1,
  },
});
