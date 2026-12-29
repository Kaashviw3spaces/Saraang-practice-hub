import { StyleSheet, Platform } from 'react-native';

export const bookingWizardStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#121212',
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  horizontalCarouselContent: {
    paddingVertical: 8,
    paddingRight: 16,
  },
  centerBox: {
    flex: 1,
    backgroundColor: '#121212',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  loadingText: {
    color: '#EFECE6',
    fontSize: 10,
    letterSpacing: 1.5,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    marginTop: 12,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },

  /* ========================================================= */
  /* HEADER (MATCHING MY REHEARSALS)                           */
  /* ========================================================= */
  headerBox: {
    marginBottom: 16,
    borderBottomWidth: 2,
    borderBottomColor: '#27272A',
    paddingBottom: 14,
  },
  headerSubtitle: {
    color: 'rgba(176, 218, 48, 0.80)',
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

  /* ========================================================= */
  /* ROOM SELECTOR ROW (IN-PLACE ROOM SWITCHER)                */
  /* ========================================================= */
  roomSelectorRow: {
    marginBottom: 16,
  },
  roomSelectorScroll: {
    paddingRight: 16,
    gap: 8,
  },
  roomPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#15151A',
    borderWidth: 1.5,
    borderColor: '#333338',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  roomPillSelected: {
    backgroundColor: '#1E1E24',
    borderColor: '#A1A1AA',
    shadowColor: '#FFFFFF',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
    ...Platform.select({
      web: {
        boxShadow: '0 0 8px rgba(255, 255, 255, 0.25)',
      },
      default: {},
    }),
  },
  roomPillDot: {
    width: 6.5,
    height: 6.5,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    marginRight: 6,
  },
  roomPillText: {
    color: '#9E9891',
    fontSize: 10,
    fontWeight: Platform.select({ web: '800', default: undefined }),
    letterSpacing: 0.8,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  roomPillTextSelected: {
    color: '#FFFFFF',
    fontWeight: '900',
  },

  /* ========================================================= */
  /* SELECTED SOUND ROOM TICKET (MATCHING BOOK SLOT TICKET)   */
  /* ========================================================= */
  selectedTicketCard: {
    backgroundColor: '#DDD7C9',
    borderWidth: 2.2,
    borderColor: '#000000',
    borderRadius: 2,
    marginBottom: 22,
    flexDirection: 'row',
    position: 'relative',
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 3, height: 3 },
    shadowOpacity: 0.85,
    shadowRadius: 0,
    elevation: 4,
  },
  selectedLeftTearStub: {
    width: 44,
    backgroundColor: '#D2CCBE',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
  },
  selectedBarcodeWrap: {
    marginVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedStubPassText: {
    color: '#524C44',
    fontSize: 8,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    letterSpacing: 1.5,
    marginTop: 8,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  selectedPerforationLine: {
    width: 0,
    borderRightWidth: 2,
    borderRightColor: '#000000',
    borderStyle: 'dashed',
  },
  selectedPunchNotch: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#0A0A0C',
    zIndex: 10,
    borderWidth: 1.8,
    borderColor: '#000000',
  },
  selectedNotchTopLeft: {
    top: -7,
    left: 37,
  },
  selectedNotchBottomLeft: {
    bottom: -7,
    left: 37,
  },
  selectedTicketMain: {
    flex: 1,
    paddingVertical: 16,
    paddingHorizontal: 16,
    position: 'relative',
    backgroundColor: '#DDD7C9',
    justifyContent: 'center',
  },
  selectedBandPhotoCutoutWrap: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    width: '36%',
    overflow: 'hidden',
    borderLeftWidth: 1.5,
    borderLeftColor: '#000000',
    backgroundColor: '#DDD7C9',
  },
  selectedBandSilhouettePhoto: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
    opacity: 0.95,
  },
  approvedWatermarkBox: {
    position: 'absolute',
    left: 16,
    top: 26,
    width: 165,
    zIndex: 1,
    opacity: 0.28,
    transform: [{ rotate: '-10deg' }],
    pointerEvents: 'none',
    ...Platform.select({
      web: {
        mixBlendMode: 'multiply',
      } as any,
      default: {},
    }),
  },
  approvedStampFrameOuter: {
    borderWidth: 2.2,
    borderColor: '#8B1E22',
    borderStyle: 'dashed',
    borderRadius: 4,
    padding: 2,
  },
  approvedStampFrameInner: {
    borderWidth: 1.2,
    borderColor: '#8B1E22',
    borderRadius: 2,
    paddingHorizontal: 10,
    paddingVertical: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  approvedStampWord: {
    color: '#8B1E22',
    fontSize: 20,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    letterSpacing: 3.5,
    lineHeight: 24,
    fontFamily: Platform.select({
      web: '"Anton", "Impact", "Arial Black", sans-serif',
      default: 'Anton',
    }),
  },
  selectedTicketHeader: {
    maxWidth: '62%',
    zIndex: 2,
  },
  rackLiveDotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  rackLiveDot: {
    width: 6.5,
    height: 6.5,
    borderRadius: 999,
    backgroundColor: '#000000',
    marginRight: 6,
  },
  pillLabel: {
    color: '#524C44',
    fontSize: 9.5,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    letterSpacing: 1.1,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  selectedSessionTitle: {
    color: '#000000',
    fontSize: 24,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    letterSpacing: 0.8,
    lineHeight: 28,
    fontFamily: Platform.select({
      web: '"Anton", "Impact", "Arial Black", sans-serif',
      default: 'Anton',
    }),
  },
  rackSessionMeta: {
    color: '#000000',
    fontSize: 10,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    letterSpacing: 0.8,
    marginTop: 4,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  paperTextureOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1,
  },
  selectedRubberStampBox: {
    position: 'absolute',
    top: 8,
    right: 8,
    borderWidth: 1.6,
    borderStyle: 'dashed',
    paddingHorizontal: 6,
    paddingVertical: 3,
    zIndex: 5,
    backgroundColor: '#B0DA30',
    borderColor: '#121212',
    transform: [{ rotate: '-8deg' }],
  },
  selectedStampText: {
    fontSize: 7.5,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    letterSpacing: 0.8,
    color: '#121212',
    fontFamily: Platform.select({
      web: '"Space Mono", "JetBrains Mono", monospace',
      default: 'JetBrains Mono',
    }),
  },

  /* ========================================================= */
  /* FORMS & PRACTICE MODES                                    */
  /* ========================================================= */
  formGroup: {
    marginBottom: 28,
  },
  fieldLabel: {
    color: '#C8C4BC',
    fontSize: 10,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    letterSpacing: 1.5,
    marginBottom: 8,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  modeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 4,
  },
  modeBtn: {
    backgroundColor: '#16161B',
    borderWidth: 1.5,
    borderColor: '#282830',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginRight: 8,
    marginBottom: 8,
  },
  modeBtnSelected: {
    borderColor: '#EF4444',
    backgroundColor: '#2C1418',
  },
  modeBtnContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  modeBtnDot: {
    width: 6.5,
    height: 6.5,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    marginRight: 7,
  },
  modeBtnText: {
    color: '#8A8A96',
    fontSize: 10.5,
    fontWeight: Platform.select({ web: '800', default: undefined }),
    letterSpacing: 0.8,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  modeBtnTextSelected: {
    color: '#FFFFFF',
    fontWeight: '900',
  },
  policyCard: {
    backgroundColor: '#141418',
    borderTopWidth: 1.2,
    borderTopColor: '#EAE6DC',
    borderLeftWidth: 0,
    borderRightWidth: 0,
    borderBottomWidth: 0,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 16,
    position: 'relative',
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 3,
    ...Platform.select({
      web: {
        boxShadow: '0 6px 18px rgba(0, 0, 0, 0.55), 0 2px 6px rgba(0, 0, 0, 0.35)',
      },
      default: {},
    }),
  },
  policyTitle: {
    color: '#F87171',
    fontSize: 11,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    letterSpacing: 1.1,
    marginBottom: 8,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  policyText: {
    color: '#FAF6EE',
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '600',
    fontFamily: Platform.select({
      ios: 'System',
      android: 'sans-serif',
      default: 'sans-serif',
    }),
  },
  warningBox: {
    backgroundColor: '#240C10',
    borderWidth: 1.5,
    borderColor: '#7D1D22',
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
  },
  warningText: {
    color: '#F87171',
    fontSize: 11,
    lineHeight: 16,
    fontWeight: Platform.select({ web: '700', default: undefined }),
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },

  /* ========================================================= */
  /* JAM & GROUP RECORDING COUNTER BANNERS                     */
  /* ========================================================= */
  jamCounterBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#15151A',
    borderWidth: 1.5,
    borderColor: '#261C20',
    borderRadius: 10,
    padding: 14,
    marginBottom: 14,
  },
  jamCounterLeft: {
    flex: 1,
  },
  jamCounterLabel: {
    color: '#9E9891',
    fontSize: 10,
    fontWeight: Platform.select({ web: '800', default: undefined }),
    letterSpacing: 0.8,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  jamCounterValue: {
    color: '#F6F2EB',
    fontSize: 18,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    marginTop: 2,
    letterSpacing: 0.8,
    fontFamily: Platform.select({
      web: '"Anton", "Oswald", sans-serif',
      default: 'Anton',
    }),
  },
  jamCounterBadge: {
    backgroundColor: '#240C10',
    borderWidth: 1,
    borderColor: '#7D1D22',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  jamCounterBadgeFull: {
    backgroundColor: '#350E14',
    borderColor: '#EF4444',
  },
  jamCounterBadgeText: {
    color: '#F87171',
    fontSize: 9,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    letterSpacing: 0.8,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },

  /* ========================================================= */
  /* INSTRUMENT CARDS (JAM, GROUP & SOLO)                      */
  /* ========================================================= */
  jamInstrumentCard: {
    width: 240,
    backgroundColor: '#15151A',
    borderWidth: 1.5,
    borderColor: '#261C20',
    borderRadius: 8,
    padding: 14,
    marginRight: 12,
    justifyContent: 'space-between',
    position: 'relative',
    overflow: 'hidden',
  },
  jamInstrumentCardSelected: {
    backgroundColor: '#181820',
    borderColor: '#7D1D22',
  },
  jamInstrumentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
    zIndex: 2,
  },
  jamInstrumentName: {
    color: '#F6F2EB',
    fontSize: 15,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    flex: 1,
    marginRight: 6,
    letterSpacing: 0.6,
    fontFamily: Platform.select({
      web: '"Anton", "Oswald", sans-serif',
      default: 'Anton',
    }),
  },
  jamInstrumentNameSelected: {
    color: '#FFFFFF',
  },
  bandTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
    zIndex: 2,
  },
  bandTagPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    backgroundColor: '#B83232',
    borderColor: '#B83232',
  },
  bandTagPillText: {
    fontSize: 8.5,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    letterSpacing: 0.8,
    color: '#121212',
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  soloCategoryText: {
    color: '#9E9891',
    fontSize: 9,
    fontWeight: Platform.select({ web: '800', default: undefined }),
    letterSpacing: 0.8,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  selectedCheckBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#240C10',
    borderWidth: 1,
    borderColor: '#7D1D22',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedCheckText: {
    color: '#F87171',
    fontSize: 9,
    fontWeight: '900',
  },
  unselectedRadioCircle: {
    width: 16,
    height: 16,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#4A4A5A',
  },
  selectedStatusStrip: {
    backgroundColor: '#240C10',
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 4,
    alignSelf: 'flex-start',
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#7D1D22',
    zIndex: 2,
  },
  selectedStatusStripText: {
    color: '#F87171',
    fontSize: 8.5,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    letterSpacing: 0.8,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },

  /* Stepper controls */
  jamStepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0D0D10',
    borderRadius: 6,
    padding: 3,
    borderWidth: 1,
    borderColor: '#261C20',
    zIndex: 2,
  },
  jamStepBtn: {
    width: 28,
    height: 28,
    backgroundColor: '#15151A',
    borderRadius: 4,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#261C20',
  },
  jamStepBtnDisabled: {
    opacity: 0.3,
  },
  jamStepBtnText: {
    color: '#F6F2EB',
    fontSize: 14,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    lineHeight: 16,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  jamStepBtnTextDisabled: {
    color: '#555566',
  },
  jamQtyBox: {
    minWidth: 28,
    height: 28,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 4,
    backgroundColor: '#16161B',
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#282830',
  },
  jamQtyBoxSelected: {
    backgroundColor: '#2C1418',
    borderColor: '#EF4444',
  },
  jamQtyText: {
    color: '#8A8A96',
    fontSize: 12,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  jamQtyTextSelected: {
    color: '#F87171',
    fontWeight: '900',
  },

  /* Solo instrument cards */
  soloInstrumentCard: {
    width: 240,
    backgroundColor: '#15151A',
    borderWidth: 1.5,
    borderColor: '#261C20',
    borderRadius: 8,
    padding: 14,
    marginRight: 12,
    justifyContent: 'space-between',
    position: 'relative',
    overflow: 'hidden',
  },
  soloInstrumentCardSelected: {
    backgroundColor: '#2C1418',
    borderColor: '#EF4444',
  },
  soloCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    zIndex: 2,
  },
  soloInstrumentName: {
    color: '#F6F2EB',
    fontSize: 15,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    flex: 1,
    marginRight: 6,
    letterSpacing: 0.6,
    fontFamily: Platform.select({
      web: '"Anton", "Oswald", sans-serif',
      default: 'Anton',
    }),
  },
  soloInstrumentNameSelected: {
    color: '#FFFFFF',
  },

  /* ========================================================= */
  /* DATE & TIME SLOT DROPDOWN                                 */
  /* ========================================================= */
  textInput: {
    backgroundColor: '#15151A',
    borderWidth: 1.5,
    borderColor: '#261C20',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#F6F2EB',
    fontSize: 12.5,
    letterSpacing: 0.8,
    fontWeight: Platform.select({ web: '800', default: undefined }),
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  quickDateRow: {
    flexDirection: 'row',
    marginTop: 8,
    gap: 8,
  },
  quickDateBtn: {
    flex: 1,
    backgroundColor: '#16161B',
    borderWidth: 1.5,
    borderColor: '#282830',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickDateBtnTodaySelected: {
    borderColor: '#EF4444',
    backgroundColor: '#2C1418',
  },
  quickDateBtnTomorrowSelected: {
    borderColor: '#EF4444',
    backgroundColor: '#2C1418',
  },
  quickDateInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickDateBtnText: {
    color: '#8A8A96',
    fontSize: 10.5,
    fontWeight: Platform.select({ web: '800', default: undefined }),
    letterSpacing: 0.8,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  quickDateBtnTextSelected: {
    color: '#F87171',
    fontWeight: '900',
  },
  quickDateBtnTomorrowTextSelected: {
    color: '#F87171',
    fontWeight: '900',
  },
  timeDropdownHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  loadingSlotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  loadingSlotsText: {
    color: '#F87171',
    fontSize: 9.5,
    fontWeight: Platform.select({ web: '800', default: undefined }),
    letterSpacing: 0.8,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  dropdownContainer: {
    position: 'relative',
    zIndex: 10,
  },
  dropdownTrigger: {
    backgroundColor: '#15151A',
    borderWidth: 1.5,
    borderColor: '#261C20',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
  },
  dropdownTriggerOpen: {
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    borderColor: '#7D1D22',
  },
  dropdownLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  dropdownTimeIcon: {
    fontSize: 14,
    marginRight: 8,
  },
  dropdownTriggerTextCol: {
    flex: 1,
  },
  dropdownActiveSessionSub: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: Platform.select({ web: '800', default: undefined }),
    marginTop: 2,
    letterSpacing: 0.6,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  dropdownValueText: {
    color: '#F6F2EB',
    fontSize: 12.5,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    letterSpacing: 0.6,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  dropdownPlaceholderText: {
    color: '#71717A',
    fontStyle: 'italic',
  },
  dropdownRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dropdownChevron: {
    color: '#EFECE6',
    fontSize: 10,
    marginLeft: 4,
  },
  dropdownMenu: {
    backgroundColor: '#15151A',
    borderWidth: 1.5,
    borderColor: '#261C20',
    borderTopWidth: 0,
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
    maxHeight: 220,
    overflow: 'hidden',
  },
  dropdownScroll: {
    maxHeight: 220,
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#261C20',
  },
  dropdownItemLeft: {
    flex: 1,
    marginRight: 8,
  },
  dropdownItemSelected: {
    backgroundColor: '#2C1418',
  },
  dropdownItemReserved: {
    backgroundColor: '#0D0D10',
    opacity: 0.45,
  },
  dropdownItemText: {
    color: '#F6F2EB',
    fontSize: 11.5,
    fontWeight: Platform.select({ web: '800', default: undefined }),
    letterSpacing: 0.6,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  dropdownItemTextSelected: {
    color: '#F87171',
    fontWeight: '900',
  },
  dropdownItemTextReserved: {
    color: '#71717A',
    textDecorationLine: 'line-through',
  },
  dropdownBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  dropdownBadgeAvailable: {
    backgroundColor: '#1E1E26',
    borderColor: '#FFFFFF',
  },
  dropdownBadgeSelected: {
    backgroundColor: '#350E14',
    borderColor: '#EF4444',
  },
  dropdownBadgeReserved: {
    backgroundColor: '#0D0D10',
    borderColor: '#261C20',
  },
  dropdownBadgeText: {
    fontSize: 8.5,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    letterSpacing: 0.8,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  dropdownBadgeTextAvailable: {
    color: '#FFFFFF',
  },
  dropdownBadgeTextSelected: {
    color: '#FFFFFF',
  },
  dropdownBadgeTextReserved: {
    color: '#71717A',
  },
  dropdownEmpty: {
    padding: 16,
    alignItems: 'center',
  },
  dropdownEmptyText: {
    color: '#8A8FA0',
    fontSize: 11,
    fontStyle: 'italic',
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  timeSlotHelper: {
    color: '#9E9891',
    fontSize: 10,
    marginTop: 6,
    letterSpacing: 0.5,
    lineHeight: 14,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  activeSlotCallout: {
    backgroundColor: '#15151A',
    borderWidth: 1.5,
    borderColor: '#261C20',
    borderRadius: 8,
    padding: 12,
    marginTop: 8,
  },
  activeSlotCalloutTitle: {
    color: '#F87171',
    fontSize: 9.5,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    letterSpacing: 1,
    marginBottom: 3,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  activeSlotCalloutText: {
    color: '#F6F2EB',
    fontSize: 10.5,
    fontWeight: Platform.select({ web: '700', default: undefined }),
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  dropdownSlotInstruments: {
    color: '#9E9891',
    fontSize: 9.5,
    marginTop: 3,
    fontWeight: Platform.select({ web: '700', default: undefined }),
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  slotActiveSessionRow: {
    marginTop: 2,
  },
  slotActiveSessionText: {
    fontSize: 9.5,
    fontWeight: Platform.select({ web: '800', default: undefined }),
    letterSpacing: 0.6,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  slotActiveSessionTextActive: {
    color: '#FFFFFF',
  },
  slotActiveSessionTextOpen: {
    color: '#FFFFFF',
  },

  /* ========================================================= */
  /* DYNAMIC PEOPLE IN ROOM TELEMETRY BOX                      */
  /* ========================================================= */
  autoPeopleBox: {
    backgroundColor: '#15151A',
    borderWidth: 1.5,
    borderColor: '#261C20',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    justifyContent: 'center',
  },
  autoPeopleBoxReserved: {
    backgroundColor: '#240C10',
    borderColor: '#7D1D22',
  },
  autoPeopleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  autoPeopleVal: {
    color: '#F6F2EB',
    fontSize: 12.5,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    letterSpacing: 0.8,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  autoPeopleValReserved: {
    color: '#F87171',
  },
  autoTag: {
    backgroundColor: '#1E1E26',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  autoTagText: {
    color: '#FFFFFF',
    fontSize: 8.5,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    letterSpacing: 0.8,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  autoTagReserved: {
    backgroundColor: '#350E14',
    borderColor: '#EF4444',
  },
  autoTagTextReserved: {
    color: '#F87171',
  },
  autoPeopleSub: {
    color: '#9E9891',
    fontSize: 10,
    marginTop: 4,
    lineHeight: 14,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },

  /* ========================================================= */
  /* MEETING SESSION CONFIG                                    */
  /* ========================================================= */
  meetingConfigBox: {
    gap: 12,
    marginBottom: 26,
  },
  meetingContextCard: {
    backgroundColor: '#141418',
    borderWidth: 1,
    borderColor: 'rgba(220, 38, 38, 0.42)',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 14,
    position: 'relative',
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.65,
    shadowRadius: 18,
    elevation: 6,
    ...Platform.select({
      web: {
        boxShadow: '0 10px 30px rgba(0, 0, 0, 0.75), 0 3px 10px rgba(0, 0, 0, 0.45)',
      },
      default: {},
    }),
  },
  meetingContextInput: {
    backgroundColor: '#0A0A0E',
    borderWidth: 1,
    borderColor: '#383842',
    borderRadius: 6,
    color: '#FAF6EE',
    fontSize: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
    marginTop: 8,
    fontWeight: Platform.select({ web: '700', default: undefined }),
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  meetingContextHelper: {
    color: '#9E9891',
    fontSize: 10,
    marginTop: 6,
    fontStyle: 'italic',
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  meetingInputRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  meetingInputCol: {
    flex: 1,
  },
  meetingSmallInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  meetingSmallInput: {
    backgroundColor: '#0D0D10',
    borderWidth: 1,
    borderColor: '#261C20',
    borderRadius: 6,
    color: '#F6F2EB',
    fontSize: 14,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    textAlign: 'center',
    paddingVertical: 5,
    paddingHorizontal: 8,
    width: 60,
    height: 38,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },
  meetingInputLimitTag: {
    color: '#8A8580',
    fontSize: 10,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    letterSpacing: 0.8,
    fontFamily: Platform.select({
      web: '"Space Mono", monospace',
      default: 'Space Mono',
    }),
  },

  /* ========================================================= */
  /* CONFIRM RESERVATION BUTTON (LOCK IN TIME FADED GREEN)     */
  /* ========================================================= */
  confirmBtn: {
    borderWidth: 1.5,
    borderColor: 'rgba(176, 218, 48, 0.50)',
    backgroundColor: 'rgba(176, 218, 48, 0.05)',
    paddingVertical: 12,
    borderRadius: 6,
    alignItems: 'center',
    marginTop: 18,
  },
  confirmBtnDisabled: {
    opacity: 0.35,
    borderColor: 'rgba(176, 218, 48, 0.25)',
    backgroundColor: 'rgba(176, 218, 48, 0.03)',
  },
  confirmBtnText: {
    color: '#F6F2EB',
    fontSize: 11.5,
    fontWeight: '900',
    letterSpacing: 0.8,
  },

  /* ========================================================= */
  /* SUCCESS PASS                                              */
  /* ========================================================= */
  ticketCard: {
    backgroundColor: '#15151A',
    borderWidth: 2,
    borderColor: '#261C20',
    borderRadius: 10,
    padding: 20,
    position: 'relative',
    overflow: 'hidden',
  },
  ticketHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
    width: '100%',
  },
  bookingId: {
    color: '#9E9891',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  ticketBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#240C10',
    borderWidth: 1,
    borderColor: '#7D1D22',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  ticketBadgeText: {
    color: '#F87171',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  ticketTitle: {
    color: '#F6F2EB',
    fontSize: 20,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    letterSpacing: 0.8,
    marginBottom: 4,
    fontFamily: Platform.select({
      web: '"Anton", "Oswald", "Arial Black", sans-serif',
      default: 'Anton',
    }),
  },
  ticketSession: {
    color: '#9E9891',
    fontSize: 11,
    fontWeight: '600',
    lineHeight: 16,
    marginBottom: 14,
  },
  ticketGrid: {
    width: '100%',
    backgroundColor: '#0D0D10',
    borderWidth: 1,
    borderColor: '#261C20',
    borderRadius: 6,
    padding: 14,
    marginBottom: 14,
  },
  ticketField: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  ticketLabel: {
    color: '#9E9891',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  ticketVal: {
    color: '#F6F2EB',
    fontSize: 11,
    fontWeight: '700',
  },
  pushNote: {
    color: '#9E9891',
    fontSize: 10,
    textAlign: 'center',
    marginBottom: 16,
    lineHeight: 14,
  },
  doneBtn: {
    borderWidth: 1.5,
    borderColor: '#10B981',
    backgroundColor: '#0E2416',
    width: '100%',
    paddingVertical: 12,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneBtnText: {
    color: '#F6F2EB',
    fontSize: 11.5,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  pastDateInput: {
    borderColor: '#F59E0B',
  },
  pastDateErrorBox: {
    marginTop: 8,
    backgroundColor: '#201808',
    borderWidth: 1,
    borderColor: '#F59E0B',
    borderRadius: 6,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  pastDateErrorText: {
    color: '#FBBF24',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
});
