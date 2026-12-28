import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { Platform } from 'react-native';
import { tokenStorage } from '../utils/tokenStorage';

const getBaseUrl = () => {
  const customUrl = (process.env as any)?.EXPO_PUBLIC_API_URL;
  if (customUrl) {
    return customUrl;
  }
  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:8001';
  }
  return 'http://localhost:8001';
};

export const API_BASE_URL = getBaseUrl();

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 12000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Callback registered by store to handle unrecoverable session expiry
let onUnauthorizedHandler: (() => void) | null = null;
export const setUnauthorizedHandler = (handler: (() => void) | null) => {
  onUnauthorizedHandler = handler;
};

// Single-flight refresh promise so parallel 401 responses share one refresh call
let refreshPromise: Promise<string | null> | null = null;

const performTokenRefresh = async (): Promise<string | null> => {
  const refreshToken = await tokenStorage.getRefreshToken();
  if (!refreshToken) return null;

  try {
    const res = await axios.post<{
      access_token: string;
      refresh_token: string;
    }>(`${API_BASE_URL}/api/auth/refresh`, { refresh_token: refreshToken }, { timeout: 10000 });
    await tokenStorage.saveTokens(res.data.access_token, res.data.refresh_token);
    return res.data.access_token;
  } catch {
    await tokenStorage.clearTokens();
    return null;
  }
};

apiClient.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  const url = config.url || '';
  if (url.includes('/api/auth/google') || url.includes('/api/auth/refresh')) {
    return config;
  }
  const token = await tokenStorage.getAccessToken();
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    const url = originalRequest?.url || '';

    const isAuthExchange =
      url.includes('/api/auth/google') ||
      url.includes('/api/auth/refresh') ||
      url.includes('/api/auth/logout');

    if (error.response?.status === 401 && originalRequest && !originalRequest._retry && !isAuthExchange) {
      originalRequest._retry = true;
      if (!refreshPromise) {
        refreshPromise = performTokenRefresh().finally(() => {
          refreshPromise = null;
        });
      }
      const newAccessToken = await refreshPromise;
      if (newAccessToken) {
        originalRequest.headers = originalRequest.headers || {};
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        return apiClient(originalRequest);
      }
      onUnauthorizedHandler?.();
    }

    return Promise.reject(error);
  }
);

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  phone_number?: string | null;
  primary_instrument?: string;
  fun_tags?: string[];
  role?: string;
  avatar_url?: string | null;
  is_rishihood_verified: boolean;
  created_at?: string | null;
}

export interface AuthSessionResponse {
  status: string;
  message: string;
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  user: AuthUser;
}

export interface LiveSession {
  id: number;
  name: string;
  participant_limit: number;
  is_strict_lockdown: boolean;
  status: 'Available' | 'On Air';
  is_occupied: boolean;
  current_session: {
    booking_id?: number;
    session_type: string;
    practice_mode?: string;
    user_name: string;
    start_time: string;
    end_time: string;
    participant_count: number;
  } | null;
}

export interface LiveRoom {
  id: number;
  name: string;
  base_capacity: number;
  max_decibel_threshold: number;
  echo_factor: number;
  status: 'Available' | 'Occupied';
  is_occupied: boolean;
  current_decibels?: number;
  current_session: {
    booking_id?: number;
    session_type: string;
    practice_mode?: string;
    user_name: string;
    start_time: string;
    end_time: string;
    participant_count: number;
    effective_decibels?: number;
    instruments?: Array<{ id: number; name: string; quantity: number }>;
  } | null;
}

export interface SessionType {
  id: number;
  name: string;
  participant_limit: number;
  is_strict_lockdown: boolean;
  description?: string;
  tagline?: string;
}

export interface Instrument {
  id: number;
  name: string;
  category: string;
  base_decibels: number;
  frequency_band: string;
}

export interface AcousticCheckRequest {
  session_type_id: number;
  practice_mode?: string;
  instruments: Array<{ instrument_id: number; quantity: number }>;
}

export interface AcousticCheckResponse {
  compatible: boolean;
  total_decibels: number;
  effective_decibels: number;
  max_allowed_decibels: number;
  echo_factor: number;
  is_strict_lockdown: boolean;
  frequency_band_distribution: Record<string, number>;
  frequency_collisions: string[];
  warnings: string[];
  rejection_reasons: string[];
}

export interface SlotAvailability {
  start_time: string;
  end_time: string;
  label: string;
  is_available: boolean;
  status: string;
  current_participants?: number;
  max_participants?: number;
  instruments_summary?: string[];
  collaborative_open?: boolean;
  has_solo?: boolean;
  booked_session_name?: string | null;
  active_session_name?: string | null;
}

export interface SessionSlotsResponse {
  session_type_id: number;
  session_name: string;
  date: string;
  operating_hours: string;
  slots: SlotAvailability[];
}

export interface CreateBookingRequest {
  session_type_id: number;
  booking_date: string;
  start_time: string;
  end_time: string;
  practice_mode?: string;
  participant_count: number;
  instruments: Array<{ instrument_id: number; quantity: number }>;
}

export interface BookingResponse {
  id: number;
  user_id: number;
  user_name: string;
  room_id: number;
  assigned_room_id?: number;
  room_name: string;
  session_type_id: number;
  session_name: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  practice_mode?: string;
  participant_count: number;
  status: 'Confirmed' | 'Cancelled' | 'Completed';
  created_at: string;
  instruments: any[];
  acoustic_warnings?: string[];
  google_calendar_event_id?: string | null;
}

export const api = {
  // Authentication (Google SSO only)
  loginWithGoogle: async (data: {
    id_token: string;
    primary_instrument?: string;
    fun_tags?: string[];
  }) => {
    const res = await apiClient.post<AuthSessionResponse>('/api/auth/google', data);
    return res.data;
  },

  getMe: async () => {
    const res = await apiClient.get<{ status: string; user: AuthUser }>('/api/auth/me');
    return res.data.user;
  },

  updateProfile: async (data: {
    name?: string;
    phone_number?: string;
    primary_instrument?: string;
    fun_tags?: string[];
  }) => {
    const res = await apiClient.patch<{ status: string; user: AuthUser }>('/api/auth/me', data);
    return res.data.user;
  },

  logout: async (refreshToken?: string | null) => {
    const res = await apiClient.post('/api/auth/logout', {
      refresh_token: refreshToken || undefined,
    });
    return res.data;
  },

  // Public Catalogues & Live Telemetry
  getLiveSessions: async () => {
    const res = await apiClient.get<{ sessions: LiveSession[]; timestamp: string }>('/api/sessions/live');
    return res.data.sessions;
  },

  getLiveRooms: async () => {
    const res = await apiClient.get<{ rooms: LiveRoom[]; timestamp: string }>('/api/rooms/live');
    return res.data.rooms;
  },

  getSessionTypes: async () => {
    const res = await apiClient.get<SessionType[]>('/api/session-types');
    return res.data;
  },

  getSessionSlots: async (sessionTypeId: number, date: string) => {
    const res = await apiClient.get<SessionSlotsResponse>(`/api/sessions/${sessionTypeId}/slots?date=${date}`);
    return res.data;
  },

  getInstruments: async () => {
    const res = await apiClient.get<Instrument[]>('/api/instruments');
    return res.data;
  },

  checkAcoustics: async (payload: AcousticCheckRequest) => {
    const res = await apiClient.post<AcousticCheckResponse>('/api/bookings/acoustic-check', payload);
    return res.data;
  },

  // Authenticated Bookings & Notifications (user derived from Bearer token on backend)
  createBooking: async (payload: CreateBookingRequest) => {
    const res = await apiClient.post<BookingResponse>('/api/bookings', payload);
    return res.data;
  },

  getUserBookings: async () => {
    const res = await apiClient.get<BookingResponse[]>('/api/bookings');
    return res.data;
  },

  cancelBooking: async (bookingId: number) => {
    const res = await apiClient.post<{ status: string; message: string }>(`/api/bookings/${bookingId}/cancel`);
    return res.data;
  },

  registerPushToken: async (pushToken: string) => {
    const res = await apiClient.post('/api/users/push-token', {
      push_token: pushToken,
      platform: Platform.OS,
    });
    return res.data;
  },

  getNowPlaying: async () => {
    const res = await apiClient.get('/api/dashboard/now-playing');
    return res.data;
  },

  getNotifications: async () => {
    const res = await apiClient.get<{ notifications: any[]; unread_count: number }>('/api/notifications');
    return res.data;
  },

  markNotificationRead: async (notificationId: number) => {
    const res = await apiClient.patch(`/api/notifications/${notificationId}/read`);
    return res.data;
  },

  markAllNotificationsRead: async () => {
    const res = await apiClient.post('/api/notifications/mark-all-read');
    return res.data;
  },

  checkActiveExpiry: async () => {
    const res = await apiClient.get<{
      has_expiring_session?: boolean;
      has_ended_session?: boolean;
      booking_id?: number;
      room_name?: string;
      session_name?: string;
      end_time?: string;
      title?: string;
      message?: string;
      action_type?: string;
      sound_loops?: number;
    }>('/api/notifications/active-expiry-check');
    return res.data;
  },

  // Dev/admin-only alert simulation helpers
  simulateExpiryWarning: async () => {
    const res = await apiClient.post('/api/notifications/simulate-expiry-warning');
    return res.data;
  },

  simulateSessionOver: async () => {
    const res = await apiClient.post('/api/notifications/simulate-session-over');
    return res.data;
  },

  // Public Club Rules & Privacy Policy + Blackouts
  getPolicy: async () => {
    const res = await apiClient.get<{
      club: string;
      updated_at: string;
      booking_rules: string[];
      privacy: {
        auth_provider: string;
        data_collected: string[];
        data_sharing: string;
        account_deletion: string;
      };
    }>('/api/policy');
    return res.data;
  },

  getPublicBlackouts: async (date?: string) => {
    const res = await apiClient.get<BlackoutItem[]>(
      date ? `/api/blackouts?date=${date}` : '/api/blackouts'
    );
    return res.data;
  },

  // Admin & Lead Operations
  adminListBookings: async (status?: string) => {
    const res = await apiClient.get<AdminBookingItem[]>(
      status ? `/api/admin/bookings?status=${encodeURIComponent(status)}` : '/api/admin/bookings'
    );
    return res.data;
  },

  adminCancelBooking: async (bookingId: number, reason?: string) => {
    const res = await apiClient.post(`/api/admin/bookings/${bookingId}/cancel`, {
      reason: reason || undefined,
    });
    return res.data;
  },

  adminListBlackouts: async () => {
    const res = await apiClient.get<BlackoutItem[]>('/api/admin/blackouts');
    return res.data;
  },

  adminCreateBlackout: async (payload: {
    room_id?: number | null;
    blackout_date: string;
    start_time: string;
    end_time: string;
    reason: string;
  }) => {
    const res = await apiClient.post<BlackoutItem>('/api/admin/blackouts', payload);
    return res.data;
  },

  adminDeleteBlackout: async (blackoutId: number) => {
    const res = await apiClient.delete(`/api/admin/blackouts/${blackoutId}`);
    return res.data;
  },

  adminListMembers: async () => {
    const res = await apiClient.get<AdminMemberItem[]>('/api/admin/members');
    return res.data;
  },

  adminUpdateMember: async (
    userId: number,
    payload: { role?: 'member' | 'lead' | 'admin'; is_active?: boolean }
  ) => {
    const res = await apiClient.patch(`/api/admin/members/${userId}`, payload);
    return res.data;
  },

  adminListAuditLogs: async () => {
    const res = await apiClient.get<AuditLogItem[]>('/api/admin/audit-logs');
    return res.data;
  },

  // Google Calendar Two-Way Sync
  getCalendarStatus: async () => {
    const res = await apiClient.get<{
      configured: boolean;
      connected: boolean;
      calendar_email: string | null;
      connected_at: string | null;
    }>('/api/calendar/status');
    return res.data;
  },

  connectGoogleCalendar: async (code: string, redirectUri: string) => {
    const res = await apiClient.post<{
      status: string;
      calendar_email: string;
      synced_existing_bookings: number;
    }>('/api/calendar/connect', { code, redirect_uri: redirectUri });
    return res.data;
  },

  disconnectGoogleCalendar: async () => {
    const res = await apiClient.post<{ status: string }>('/api/calendar/disconnect');
    return res.data;
  },
};

export interface BlackoutItem {
  id: number;
  room_id: number | null;
  room_name: string;
  blackout_date: string;
  start_time: string;
  end_time: string;
  reason: string;
  created_by?: number | null;
  created_at?: string | null;
}

export interface AdminBookingItem {
  id: number;
  user_id: number;
  user_name: string;
  user_email: string;
  room_id: number;
  room_name: string;
  session_name: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  practice_mode?: string;
  participant_count: number;
  status: string;
}

export interface AdminMemberItem {
  id: number;
  name: string;
  email: string;
  primary_instrument?: string | null;
  role: 'member' | 'lead' | 'admin';
  is_active: boolean;
  last_login_at?: string | null;
}

export interface AuditLogItem {
  id: number;
  actor_email: string;
  action: string;
  target_type?: string | null;
  target_id?: number | null;
  details: Record<string, any>;
  created_at?: string | null;
}
