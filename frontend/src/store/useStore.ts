import { create } from 'zustand';
import {
  api,
  AuthUser,
  LiveSession,
  SessionType,
  Instrument,
  BookingResponse,
  AcousticCheckResponse,
  setUnauthorizedHandler,
} from '../api/client';
import { playNotificationSound } from '../utils/sound';
import { tokenStorage } from '../utils/tokenStorage';
import { signOutNativeGoogle } from '../utils/nativeGoogleSignIn';
import { getLocalDateString } from '../utils/date';

export interface InAppNotification {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'success' | 'alert';
  timestamp: string;
  actionText?: string;
  onAction?: () => void;
  soundLoops?: number;
}

export interface MemberProfile {
  id: number;
  name: string;
  email: string;
  phoneNumber?: string | null;
  primaryInstrument?: string;
  funTags?: string[];
  role?: string;
  avatarUrl?: string | null;
  isRishihoodVerified?: boolean;
}

const mapAuthUser = (u: AuthUser): MemberProfile => ({
  id: u.id,
  name: u.name,
  email: u.email,
  phoneNumber: u.phone_number,
  primaryInstrument: u.primary_instrument || 'Electric Guitar',
  funTags: u.fun_tags || [],
  role: u.role || 'member',
  avatarUrl: u.avatar_url,
  isRishihoodVerified: u.is_rishihood_verified,
});

export interface BookingWizardState {
  step: 1 | 2 | 3;
  selectedSession: SessionType | null;
  practiceMode: string;
  meetingContext: string;
  bookingDate: string;
  startTime: string;
  durationMinutes: number;
  participantCount: number;
  instruments: Record<number, number>;
  acousticPreview: AcousticCheckResponse | null;
  isCheckingAcoustics: boolean;
  rejectionModal: {
    isOpen: boolean;
    reason: string;
    details?: any;
  };
}

interface AppState {
  // Authentication & Session
  isAuthenticated: boolean;
  isHydratingAuth: boolean;
  currentUser: MemberProfile | null;
  setSession: (user: AuthUser, accessToken: string, refreshToken: string) => Promise<void>;
  setCurrentUser: (user: MemberProfile) => void;
  hydrateSession: () => Promise<void>;
  logout: () => Promise<void>;

  // Live Telemetry
  liveSessions: LiveSession[];
  setLiveSessions: (sessions: LiveSession[]) => void;
  isLoadingLiveSessions: boolean;
  setIsLoadingLiveSessions: (loading: boolean) => void;

  // Catalogues
  sessionTypes: SessionType[];
  setSessionTypes: (types: SessionType[]) => void;
  instruments: Instrument[];
  setInstruments: (instruments: Instrument[]) => void;

  // User Bookings
  userBookings: BookingResponse[];
  setUserBookings: (bookings: BookingResponse[]) => void;
  isLoadingBookings: boolean;
  setIsLoadingBookings: (loading: boolean) => void;

  // Booking Wizard
  wizard: BookingWizardState;
  setWizardStep: (step: 1 | 2 | 3) => void;
  selectSession: (session: SessionType) => void;
  setPracticeMode: (mode: string) => void;
  setMeetingContext: (context: string) => void;
  setBookingDateTime: (date: string, time: string, duration: number) => void;
  setParticipantCount: (count: number) => void;
  setInstrumentQuantity: (instrumentId: number, qty: number) => void;
  setAcousticPreview: (preview: AcousticCheckResponse | null) => void;
  setIsCheckingAcoustics: (checking: boolean) => void;
  openRejectionModal: (reason: string, details?: any) => void;
  closeRejectionModal: () => void;
  resetWizard: () => void;

  // Notifications
  activeNotification: InAppNotification | null;
  showNotification: (notification: Omit<InAppNotification, 'id' | 'timestamp'>) => void;
  dismissNotification: () => void;
}

const createInitialWizard = (): BookingWizardState => ({
  step: 1,
  selectedSession: null,
  practiceMode: 'Solo Practice',
  meetingContext: '',
  bookingDate: getLocalDateString(),
  startTime: '16:00:00',
  durationMinutes: 60,
  participantCount: 2,
  instruments: {},
  acousticPreview: null,
  isCheckingAcoustics: false,
  rejectionModal: {
    isOpen: false,
    reason: '',
  },
});

export const useStore = create<AppState>((set) => ({
  isAuthenticated: false,
  isHydratingAuth: true,
  currentUser: null,

  setSession: async (user, accessToken, refreshToken) => {
    await tokenStorage.saveTokens(accessToken, refreshToken);
    set({
      currentUser: mapAuthUser(user),
      isAuthenticated: true,
      isHydratingAuth: false,
    });
  },

  setCurrentUser: (user) => set({ currentUser: user }),

  hydrateSession: async () => {
    set({ isHydratingAuth: true });
    try {
      const token = await tokenStorage.getAccessToken();
      if (!token) {
        set({ isAuthenticated: false, currentUser: null, isHydratingAuth: false });
        return;
      }
      const user = await api.getMe();
      set({
        currentUser: mapAuthUser(user),
        isAuthenticated: true,
        isHydratingAuth: false,
      });
    } catch {
      await tokenStorage.clearTokens();
      set({ isAuthenticated: false, currentUser: null, isHydratingAuth: false });
    }
  },

  logout: async () => {
    try {
      const refreshToken = await tokenStorage.getRefreshToken();
      const accessToken = await tokenStorage.getAccessToken();
      if (accessToken) {
        await api.logout(refreshToken);
      }
    } catch {
      // Clear local session even if server is unreachable
    } finally {
      await Promise.all([tokenStorage.clearTokens(), signOutNativeGoogle()]);
      set({
        isAuthenticated: false,
        currentUser: null,
        userBookings: [],
        wizard: createInitialWizard(),
      });
    }
  },

  liveSessions: [],
  setLiveSessions: (sessions) => set({ liveSessions: sessions }),
  isLoadingLiveSessions: false,
  setIsLoadingLiveSessions: (loading) => set({ isLoadingLiveSessions: loading }),

  sessionTypes: [],
  setSessionTypes: (sessionTypes) => set({ sessionTypes }),
  instruments: [],
  setInstruments: (instruments) => set({ instruments }),

  userBookings: [],
  setUserBookings: (userBookings) => set({ userBookings }),
  isLoadingBookings: false,
  setIsLoadingBookings: (loading) => set({ isLoadingBookings: loading }),

  wizard: createInitialWizard(),

  setWizardStep: (step) =>
    set((state) => ({ wizard: { ...state.wizard, step } })),

  selectSession: (session) => {
    const sName = (session.name || '').toLowerCase();
    const defaultMode = sName.includes('session b')
      ? 'Collaborative Practice'
      : sName.includes('jam')
      ? 'Collaborative Practice'
      : sName.includes('recording')
      ? 'Solo Recording'
      : sName.includes('meeting')
      ? 'Meeting'
      : 'Solo Practice';

    const defaultParticipants = sName.includes('meeting') ? 2 : 1;

    set((state) => ({
      wizard: {
        ...state.wizard,
        selectedSession: session,
        practiceMode: defaultMode,
        meetingContext: '',
        participantCount: defaultParticipants,
        step: 2,
        instruments: {},
        acousticPreview: null,
      },
    }));
  },

  setPracticeMode: (practiceMode) =>
    set((state) => ({
      wizard: {
        ...state.wizard,
        practiceMode,
        participantCount: practiceMode.toLowerCase() === 'full band rehearsal' ? 4 : 1,
        instruments: {},
        acousticPreview: null,
      },
    })),

  setMeetingContext: (meetingContext) =>
    set((state) => ({
      wizard: { ...state.wizard, meetingContext },
    })),

  setBookingDateTime: (date, time, duration) =>
    set((state) => ({
      wizard: {
        ...state.wizard,
        bookingDate: date,
        startTime: time,
        durationMinutes: duration,
      },
    })),

  setParticipantCount: (count) =>
    set((state) => ({
      wizard: { ...state.wizard, participantCount: count },
    })),

  setInstrumentQuantity: (instrumentId, qty) =>
    set((state) => {
      const updated = { ...state.wizard.instruments };
      if (qty <= 0) {
        delete updated[instrumentId];
      } else {
        updated[instrumentId] = qty;
      }
      return { wizard: { ...state.wizard, instruments: updated } };
    }),

  setAcousticPreview: (preview) =>
    set((state) => ({ wizard: { ...state.wizard, acousticPreview: preview } })),

  setIsCheckingAcoustics: (checking) =>
    set((state) => ({ wizard: { ...state.wizard, isCheckingAcoustics: checking } })),

  openRejectionModal: (reason, details) =>
    set((state) => ({
      wizard: {
        ...state.wizard,
        rejectionModal: { isOpen: true, reason, details },
      },
    })),

  closeRejectionModal: () =>
    set((state) => ({
      wizard: {
        ...state.wizard,
        rejectionModal: { isOpen: false, reason: '', details: undefined },
      },
    })),

  resetWizard: () => set({ wizard: createInitialWizard() }),

  activeNotification: null,
  showNotification: (notification) => {
    const loops = notification.soundLoops ?? (notification.type === 'alert' ? 4 : 3);
    playNotificationSound(notification.type, loops);
    set({
      activeNotification: {
        ...notification,
        soundLoops: loops,
        id: Math.random().toString(36).substring(7),
        timestamp: new Date().toLocaleTimeString(),
      },
    });
  },
  dismissNotification: () => set({ activeNotification: null }),
}));

// Automatically return to LoginScreen when refresh token fails or is revoked
setUnauthorizedHandler(() => {
  useStore.setState({
    isAuthenticated: false,
    currentUser: null,
    userBookings: [],
    wizard: createInitialWizard(),
  });
});
