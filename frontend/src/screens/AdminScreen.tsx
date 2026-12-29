import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Platform,
} from 'react-native';
import {
  api,
  AdminBookingItem,
  AdminMemberItem,
  AuditLogItem,
  BlackoutItem,
} from '../api/client';
import { useStore } from '../store/useStore';
import { getLocalDateString, formatTime12h } from '../utils/date';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { RockTextureOverlay } from '../components/RockTextureOverlay';
import { LightningSvg } from '../components/LightningSvg';

type AdminTab = 'bookings' | 'blackouts' | 'members' | 'logs';
type BookingFilter = 'all' | 'Confirmed' | 'Cancelled';

interface AdminScreenProps {
  onBack: () => void;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}(:\d{2})?$/;

const formatDetails = (details: Record<string, any> | undefined): string => {
  if (!details) return '';
  return Object.entries(details)
    .map(([k, v]) => `${k.replace(/_/g, ' ')}: ${String(v)}`)
    .join('  ·  ');
};

export const AdminScreen: React.FC<AdminScreenProps> = ({ onBack }) => {
  const { currentUser, showNotification } = useStore();
  const isSuperAdmin = currentUser?.role === 'admin';
  const isPrivileged = isSuperAdmin || currentUser?.role === 'lead';

  const [tab, setTab] = useState<AdminTab>('bookings');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [bookings, setBookings] = useState<AdminBookingItem[]>([]);
  const [bookingFilter, setBookingFilter] = useState<BookingFilter>('Confirmed');
  const [confirmCancelId, setConfirmCancelId] = useState<number | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const [blackouts, setBlackouts] = useState<BlackoutItem[]>([]);
  const todayStr = getLocalDateString();
  const [boDate, setBoDate] = useState(todayStr);
  const [boStart, setBoStart] = useState('14:00');
  const [boEnd, setBoEnd] = useState('16:00');
  const [boReason, setBoReason] = useState('');
  const [isSavingBo, setIsSavingBo] = useState(false);
  const [confirmDeleteBoId, setConfirmDeleteBoId] = useState<number | null>(null);

  const [members, setMembers] = useState<AdminMemberItem[]>([]);
  const [memberSearch, setMemberSearch] = useState('');
  const [confirmSuspendId, setConfirmSuspendId] = useState<number | null>(null);

  const [logs, setLogs] = useState<AuditLogItem[]>([]);

  const loadData = useCallback(async () => {
    if (!isPrivileged) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      if (tab === 'bookings') {
        const statusParam = bookingFilter === 'all' ? undefined : bookingFilter;
        setBookings(await api.adminListBookings(statusParam));
      } else if (tab === 'blackouts') {
        setBlackouts(await api.adminListBlackouts());
      } else if (tab === 'members') {
        setMembers(await api.adminListMembers());
      } else {
        setLogs(await api.adminListAuditLogs());
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.detail || 'Could not load admin data.');
    } finally {
      setLoading(false);
    }
  }, [tab, bookingFilter, isPrivileged]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Defense-in-depth UI guard (server still enforces RBAC on every request)
  if (!isPrivileged) return null;

  const submitOverrideCancel = async (bookingId: number) => {
    setErrorMsg(null);
    try {
      await api.adminCancelBooking(
        bookingId,
        cancelReason.trim() || 'Cancelled by club lead/admin.'
      );
      setConfirmCancelId(null);
      setCancelReason('');
      showNotification({
        title: 'SLOT RELEASED',
        message: `Booking #${bookingId} cancelled and member notified.`,
        type: 'warning',
      });
      loadData();
    } catch (err: any) {
      setErrorMsg(err.response?.data?.detail || 'Could not cancel booking.');
    }
  };

  const normalizeTime = (val: string) => (val.trim().length === 5 ? `${val.trim()}:00` : val.trim());

  const handleCreateBlackout = async () => {
    setErrorMsg(null);
    if (!DATE_RE.test(boDate.trim())) {
      setErrorMsg('Use date format YYYY-MM-DD (e.g. 2026-12-30).');
      return;
    }
    if (!TIME_RE.test(boStart.trim()) || !TIME_RE.test(boEnd.trim())) {
      setErrorMsg('Use time format HH:MM (e.g. 14:00 and 16:00).');
      return;
    }
    if (boReason.trim().length < 2) {
      setErrorMsg('Enter a short reason (e.g. Exam week, soundcheck, repairs).');
      return;
    }

    setIsSavingBo(true);
    try {
      await api.adminCreateBlackout({
        room_id: null,
        blackout_date: boDate.trim(),
        start_time: normalizeTime(boStart),
        end_time: normalizeTime(boEnd),
        reason: boReason.trim(),
      });
      setBoReason('');
      showNotification({
        title: 'BLACKOUT ADDED',
        message: `Blocked ${boDate.trim()} (${boStart.trim().slice(0, 5)}-${boEnd.trim().slice(0, 5)}).`,
        type: 'success',
      });
      loadData();
    } catch (err: any) {
      setErrorMsg(err.response?.data?.detail || 'Could not create blackout.');
    } finally {
      setIsSavingBo(false);
    }
  };

  const handleDeleteBlackout = async (id: number) => {
    setErrorMsg(null);
    try {
      await api.adminDeleteBlackout(id);
      setConfirmDeleteBoId(null);
      loadData();
    } catch (err: any) {
      setErrorMsg(err.response?.data?.detail || 'Could not delete blackout.');
    }
  };

  const handleRoleChange = async (member: AdminMemberItem, nextRole: 'member' | 'lead') => {
    setErrorMsg(null);
    try {
      await api.adminUpdateMember(member.id, { role: nextRole });
      showNotification({
        title: 'ROLE UPDATED',
        message: `${member.name} is now ${nextRole.toUpperCase()}.`,
        type: 'success',
      });
      loadData();
    } catch (err: any) {
      setErrorMsg(err.response?.data?.detail || 'Could not update role.');
    }
  };

  const handleToggleActive = async (member: AdminMemberItem) => {
    setErrorMsg(null);
    try {
      await api.adminUpdateMember(member.id, { is_active: !member.is_active });
      setConfirmSuspendId(null);
      showNotification({
        title: member.is_active ? 'MEMBER SUSPENDED' : 'MEMBER RESTORED',
        message: `${member.name}'s access was updated.`,
        type: member.is_active ? 'warning' : 'success',
      });
      loadData();
    } catch (err: any) {
      setErrorMsg(err.response?.data?.detail || 'Could not update member status.');
    }
  };

  const filteredMembers = members.filter((m) => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return true;
    return m.name.toLowerCase().includes(q) || m.email.toLowerCase().includes(q);
  });

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Compact Header */}
      <View style={styles.headerBox}>
        <View style={styles.rowBetween}>
          <TouchableOpacity
            onPress={onBack}
            style={styles.backRow}
            accessibilityRole="button"
            accessibilityLabel="Back to profile"
          >
            <Text style={styles.backText}>← PROFILE</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={loadData}
            style={styles.refreshBtn}
            accessibilityRole="button"
            accessibilityLabel="Refresh admin data"
          >
            <Text style={styles.refreshText}>↻ REFRESH</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.headerSubtitle}>
          CLUB OPS // {(currentUser?.role || 'lead').toUpperCase()}
        </Text>
        <Text style={styles.headerTitle}>ADMIN CONTROL</Text>
      </View>

      {/* Sub-navigation */}
      <View style={styles.subTabRow}>
        {(isSuperAdmin
          ? (['bookings', 'blackouts', 'members', 'logs'] as AdminTab[])
          : (['bookings', 'blackouts', 'members'] as AdminTab[])
        ).map((t) => {
          const active = tab === t;
          return (
            <TouchableOpacity
              key={t}
              style={[styles.subTab, active && styles.subTabActive]}
              accessibilityRole="tab"
              accessibilityLabel={`${t} tab`}
              accessibilityState={{ selected: active }}
              onPress={() => {
                setErrorMsg(null);
                setTab(t);
              }}
            >
              <Text style={[styles.subTabText, active && styles.subTabTextActive]}>
                {t.toUpperCase()}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {errorMsg && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      )}

      {/* Bookings status filter pills */}
      {tab === 'bookings' && (
        <View style={styles.filterRow}>
          {(['Confirmed', 'Cancelled', 'all'] as BookingFilter[]).map((f) => {
            const active = bookingFilter === f;
            return (
              <TouchableOpacity
                key={f}
                style={[styles.filterPill, active && styles.filterPillActive]}
                onPress={() => setBookingFilter(f)}
                accessibilityRole="button"
                accessibilityLabel={`Filter bookings by ${f}`}
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                  {f.toUpperCase()}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {/* Member search */}
      {tab === 'members' && (
        <TextInput
          style={styles.searchInput}
          value={memberSearch}
          onChangeText={setMemberSearch}
          maxLength={100}
          placeholder="Search name or @rishihood.edu.in email..."
          placeholderTextColor="#71717A"
        />
      )}

      {/* Compact Blackout Form */}
      {tab === 'blackouts' && (
        <View style={styles.card}>
          <RockTextureOverlay pattern="mesh" opacity={0.05} />
          <Text style={styles.cardHeading}>NEW BLACKOUT WINDOW</Text>

          <View style={styles.rowGap}>
            <View style={{ flex: 1.3 }}>
              <Text style={styles.fieldLabel}>DATE</Text>
              <TextInput
                style={styles.input}
                value={boDate}
                onChangeText={setBoDate}
                placeholder="YYYY-MM-DD"
                placeholderTextColor="#666"
              />
            </View>
            <View style={{ flex: 0.9 }}>
              <Text style={styles.fieldLabel}>FROM</Text>
              <TextInput style={styles.input} value={boStart} onChangeText={setBoStart} placeholder="14:00" placeholderTextColor="#666" />
            </View>
            <View style={{ flex: 0.9 }}>
              <Text style={styles.fieldLabel}>TO</Text>
              <TextInput style={styles.input} value={boEnd} onChangeText={setBoEnd} placeholder="16:00" placeholderTextColor="#666" />
            </View>
          </View>

          <TextInput
            style={styles.input}
            value={boReason}
            onChangeText={setBoReason}
            maxLength={200}
            placeholder="Reason (e.g. Exam week, soundcheck, repairs)"
            placeholderTextColor="#666"
          />

          <AnimatedPressable
            style={styles.primaryBtn}
            onPress={handleCreateBlackout}
            disabled={isSavingBo}
            scaleTo={0.97}
          >
            {isSavingBo ? (
              <ActivityIndicator size="small" color="#121212" />
            ) : (
              <Text style={styles.primaryBtnText}>BLOCK SLOT</Text>
            )}
          </AnimatedPressable>
        </View>
      )}

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#B0DA30" />
        </View>
      ) : (
        <>
          {tab === 'bookings' &&
            (bookings.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyText}>No {bookingFilter === 'all' ? '' : bookingFilter.toLowerCase() + ' '}bookings found.</Text>
              </View>
            ) : (
              bookings.map((b) => {
                const isConfirmed = b.status === 'Confirmed';
                const confirming = confirmCancelId === b.id;
                return (
                  <View key={b.id} style={[styles.card, !isConfirmed && { opacity: 0.55 }]}>
                    <View style={styles.rowBetween}>
                      <Text style={isConfirmed ? styles.metaLime : styles.metaText}>
                        #{b.id} · {b.status.toUpperCase()}
                      </Text>
                      <Text style={styles.metaText}>{b.booking_date}</Text>
                    </View>
                    <Text style={styles.itemTitle}>{b.user_name}</Text>
                    <Text style={styles.itemSub}>{b.user_email}</Text>
                    <Text style={styles.itemDetail}>
                      {b.session_name} · {formatTime12h(b.start_time)}-{formatTime12h(b.end_time)}
                    </Text>

                    {isConfirmed && !confirming && (
                      <AnimatedPressable
                        style={styles.dangerBtn}
                        onPress={() => {
                          setConfirmCancelId(b.id);
                          setCancelReason('');
                        }}
                        scaleTo={0.97}
                      >
                        <Text style={styles.dangerBtnText}>OVERRIDE CANCEL</Text>
                      </AnimatedPressable>
                    )}

                    {isConfirmed && confirming && (
                      <View style={styles.confirmBox}>
                        <TextInput
                          style={[styles.input, { marginBottom: 8 }]}
                          value={cancelReason}
                          onChangeText={setCancelReason}
                          maxLength={200}
                          placeholder="Reason sent to member (optional)"
                          placeholderTextColor="#71717A"
                        />
                        <View style={styles.rowGap}>
                          <AnimatedPressable
                            style={styles.secondaryBtn}
                            onPress={() => setConfirmCancelId(null)}
                            containerStyle={{ flex: 1 }}
                            scaleTo={0.97}
                          >
                            <Text style={styles.secondaryBtnText}>KEEP</Text>
                          </AnimatedPressable>
                          <AnimatedPressable
                            style={styles.dangerBtnSolid}
                            onPress={() => submitOverrideCancel(b.id)}
                            containerStyle={{ flex: 1 }}
                            scaleTo={0.97}
                          >
                            <Text style={styles.dangerBtnText}>CONFIRM CANCEL</Text>
                          </AnimatedPressable>
                        </View>
                      </View>
                    )}
                  </View>
                );
              })
            ))}

          {tab === 'blackouts' &&
            (blackouts.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyText}>No scheduled blackouts.</Text>
              </View>
            ) : (
              blackouts.map((bo) => {
                const confirming = confirmDeleteBoId === bo.id;
                return (
                  <View key={bo.id} style={styles.card}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.metaAmber}>BLACKOUT WINDOW</Text>
                      <Text style={styles.metaText}>{bo.blackout_date}</Text>
                    </View>
                    <Text style={styles.itemTitle}>{bo.reason}</Text>
                    <Text style={styles.itemDetail}>
                      {formatTime12h(bo.start_time)}-{formatTime12h(bo.end_time)}
                    </Text>
                    {!confirming ? (
                      <AnimatedPressable
                        style={styles.dangerBtn}
                        onPress={() => setConfirmDeleteBoId(bo.id)}
                        scaleTo={0.97}
                      >
                        <Text style={styles.dangerBtnText}>REMOVE</Text>
                      </AnimatedPressable>
                    ) : (
                      <View style={styles.rowGap}>
                        <AnimatedPressable
                          style={styles.secondaryBtn}
                          onPress={() => setConfirmDeleteBoId(null)}
                          containerStyle={{ flex: 1 }}
                          scaleTo={0.97}
                        >
                          <Text style={styles.secondaryBtnText}>KEEP</Text>
                        </AnimatedPressable>
                        <AnimatedPressable
                          style={styles.dangerBtnSolid}
                          onPress={() => handleDeleteBlackout(bo.id)}
                          containerStyle={{ flex: 1 }}
                          scaleTo={0.97}
                        >
                          <Text style={styles.dangerBtnText}>CONFIRM DELETE</Text>
                        </AnimatedPressable>
                      </View>
                    )}
                  </View>
                );
              })
            ))}

          {tab === 'members' &&
            (filteredMembers.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyText}>No members match "{memberSearch}".</Text>
              </View>
            ) : (
              filteredMembers.map((m) => {
                const confirming = confirmSuspendId === m.id;
                return (
                  <View key={m.id} style={[styles.card, !m.is_active && styles.suspendedCard]}>
                    <View style={styles.rowBetween}>
                      <View style={styles.badgeRow}>
                        <Text
                          style={[
                            styles.roleBadge,
                            m.role === 'admin'
                              ? styles.roleAdmin
                              : m.role === 'lead'
                              ? styles.roleLead
                              : styles.roleMember,
                          ]}
                        >
                          {m.role.toUpperCase()}
                        </Text>
                        {!m.is_active && (
                          <Text style={styles.suspendedBadge}>SUSPENDED</Text>
                        )}
                      </View>
                      <Text style={styles.metaText}>#{m.id}</Text>
                    </View>
                    <Text style={styles.itemTitle}>{m.name}</Text>
                    <Text style={styles.itemSub}>{m.email}</Text>

                    {isSuperAdmin && m.id !== currentUser?.id && m.role !== 'admin' && (
                      !confirming ? (
                        <View style={styles.rowGap}>
                          <AnimatedPressable
                            style={styles.secondaryBtn}
                            onPress={() => handleRoleChange(m, m.role === 'lead' ? 'member' : 'lead')}
                            scaleTo={0.97}
                            containerStyle={{ flex: 1 }}
                          >
                            <Text style={styles.secondaryBtnText}>
                              {m.role === 'lead' ? 'MAKE MEMBER' : 'MAKE LEAD'}
                            </Text>
                          </AnimatedPressable>
                          <AnimatedPressable
                            style={styles.dangerBtn}
                            onPress={() => setConfirmSuspendId(m.id)}
                            scaleTo={0.97}
                            containerStyle={{ flex: 1 }}
                          >
                            <Text style={styles.dangerBtnText}>
                              {m.is_active ? 'SUSPEND' : 'UNSUSPEND'}
                            </Text>
                          </AnimatedPressable>
                        </View>
                      ) : (
                        <View style={styles.rowGap}>
                          <AnimatedPressable
                            style={styles.secondaryBtn}
                            onPress={() => setConfirmSuspendId(null)}
                            containerStyle={{ flex: 1 }}
                            scaleTo={0.97}
                          >
                            <Text style={styles.secondaryBtnText}>CANCEL</Text>
                          </AnimatedPressable>
                          <AnimatedPressable
                            style={styles.dangerBtnSolid}
                            onPress={() => handleToggleActive(m)}
                            containerStyle={{ flex: 1 }}
                            scaleTo={0.97}
                          >
                            <Text style={styles.dangerBtnText}>
                              {m.is_active ? 'CONFIRM SUSPEND' : 'CONFIRM RESTORE'}
                            </Text>
                          </AnimatedPressable>
                        </View>
                      )
                    )}
                  </View>
                );
              })
            ))}

          {tab === 'logs' &&
            (logs.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyText}>No admin actions logged yet.</Text>
              </View>
            ) : (
              logs.map((l) => (
                <View key={l.id} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <LightningSvg color="#B0DA30" size={11} style={{ marginRight: 5 }} />
                      <Text style={styles.metaLime}>{l.action.toUpperCase()}</Text>
                    </View>
                    <Text style={styles.metaText}>
                      {(l.created_at || '').slice(0, 16).replace('T', ' ')}
                    </Text>
                  </View>
                  <Text style={styles.itemSub}>{l.actor_email || 'system'}</Text>
                  {formatDetails(l.details) ? (
                    <Text style={styles.itemDetail}>{formatDetails(l.details)}</Text>
                  ) : null}
                </View>
              ))
            ))}
        </>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#121212' },
  content: { padding: 14, paddingBottom: 36 },
  headerBox: {
    marginBottom: 12,
    borderBottomWidth: 2,
    borderBottomColor: '#27272A',
    paddingBottom: 10,
  },
  backRow: { alignSelf: 'flex-start', paddingVertical: 2 },
  backText: { color: '#9E9891', fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  refreshBtn: { paddingVertical: 2, paddingHorizontal: 6 },
  refreshText: { color: '#B0DA30', fontSize: 10, fontWeight: '900', letterSpacing: 0.8 },
  headerSubtitle: {
    color: '#B0DA30',
    fontSize: 9,
    letterSpacing: 1.4,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    marginTop: 6,
    marginBottom: 2,
    fontFamily: Platform.select({ web: '"Space Mono", monospace', default: 'Space Mono' }),
  },
  headerTitle: {
    color: '#EFECE6',
    fontSize: 24,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    letterSpacing: 1.2,
    fontFamily: Platform.select({ web: '"Anton", "Oswald", "Arial Black", sans-serif', default: 'Anton' }),
  },
  subTabRow: { flexDirection: 'row', gap: 6, marginBottom: 12 },
  subTab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 6,
    backgroundColor: '#15151A',
    borderWidth: 1.5,
    borderColor: '#262635',
    alignItems: 'center',
  },
  subTabActive: { borderColor: '#C93032', backgroundColor: '#240C10' },
  subTabText: { color: '#A1A1AA', fontSize: 10, fontWeight: '800', letterSpacing: 0.7 },
  subTabTextActive: { color: '#EFECE6' },
  filterRow: { flexDirection: 'row', gap: 6, marginBottom: 10 },
  filterPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: '#15151A',
    borderWidth: 1,
    borderColor: '#262635',
  },
  filterPillActive: { borderColor: '#B0DA30', backgroundColor: '#16240B' },
  filterPillText: { color: '#9E9891', fontSize: 9, fontWeight: '800', letterSpacing: 0.7 },
  filterPillTextActive: { color: '#B0DA30' },
  searchInput: {
    backgroundColor: '#0D0D10',
    borderWidth: 1.5,
    borderColor: '#262635',
    borderRadius: 6,
    color: '#F6F2EB',
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontSize: 12,
    marginBottom: 10,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  roomChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 5,
    backgroundColor: '#1E1E28',
    borderWidth: 1,
    borderColor: '#333344',
  },
  roomChipActive: { backgroundColor: '#201808', borderColor: '#F59E0B' },
  roomChipText: { color: '#A1A1AA', fontSize: 10, fontWeight: '700' },
  roomChipTextActive: { color: '#FBBF24' },
  card: {
    backgroundColor: '#15151A',
    borderWidth: 1.5,
    borderColor: '#262635',
    borderRadius: 8,
    padding: 12,
    marginBottom: 10,
    overflow: 'hidden',
  },
  suspendedCard: { borderColor: '#7D1D22', opacity: 0.72 },
  cardHeading: { color: '#EFECE6', fontSize: 11, fontWeight: '900', letterSpacing: 1, marginBottom: 8 },
  fieldLabel: { color: '#9E9891', fontSize: 9, fontWeight: '800', letterSpacing: 0.7, marginBottom: 4 },
  input: {
    backgroundColor: '#0D0D10',
    borderWidth: 1.5,
    borderColor: '#262635',
    borderRadius: 6,
    color: '#F6F2EB',
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 12,
    marginBottom: 8,
  },
  rowGap: { flexDirection: 'row', gap: 8, marginTop: 4 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  roleBadge: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.7,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
  },
  roleAdmin: { backgroundColor: '#16240B', color: '#B0DA30' },
  roleLead: { backgroundColor: '#201808', color: '#FBBF24' },
  roleMember: { backgroundColor: '#1E1E28', color: '#A1A1AA' },
  suspendedBadge: {
    backgroundColor: '#2E060A',
    color: '#FF8A8A',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.7,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
  },
  metaText: { color: '#9E9891', fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  metaLime: { color: '#B0DA30', fontSize: 10, fontWeight: '900', letterSpacing: 0.6 },
  metaAmber: { color: '#FBBF24', fontSize: 10, fontWeight: '900', letterSpacing: 0.6 },
  itemTitle: { color: '#F6F2EB', fontSize: 14, fontWeight: '900', marginBottom: 1 },
  itemSub: { color: '#9E9891', fontSize: 11, marginBottom: 3 },
  itemDetail: { color: '#D4D4D8', fontSize: 11, lineHeight: 15, marginBottom: 6 },
  confirmBox: {
    backgroundColor: '#0D0D10',
    borderWidth: 1,
    borderColor: '#7D1D22',
    borderRadius: 6,
    padding: 8,
    marginTop: 6,
  },
  primaryBtn: {
    backgroundColor: '#EFECE6',
    paddingVertical: 10,
    borderRadius: 6,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#121212', fontSize: 11, fontWeight: '900', letterSpacing: 1 },
  secondaryBtn: {
    backgroundColor: '#1E1E28',
    borderWidth: 1.5,
    borderColor: '#3F3F4F',
    paddingVertical: 8,
    borderRadius: 6,
    alignItems: 'center',
  },
  secondaryBtnText: { color: '#EFECE6', fontSize: 10, fontWeight: '900', letterSpacing: 0.7 },
  dangerBtn: {
    borderWidth: 1.5,
    borderColor: '#7D1D22',
    backgroundColor: '#240C10',
    paddingVertical: 8,
    borderRadius: 6,
    alignItems: 'center',
  },
  dangerBtnSolid: {
    borderWidth: 1.5,
    borderColor: '#EF4444',
    backgroundColor: '#991B1B',
    paddingVertical: 8,
    borderRadius: 6,
    alignItems: 'center',
  },
  dangerBtnText: { color: '#F6F2EB', fontSize: 10, fontWeight: '900', letterSpacing: 0.7 },
  centerBox: { padding: 32, alignItems: 'center' },
  emptyBox: {
    backgroundColor: '#15151A',
    borderWidth: 1.5,
    borderColor: '#262635',
    borderRadius: 8,
    padding: 20,
    alignItems: 'center',
  },
  emptyText: { color: '#9E9891', fontSize: 12 },
  errorBox: {
    backgroundColor: '#2E060A',
    borderWidth: 1,
    borderColor: '#EF4444',
    borderRadius: 8,
    padding: 10,
    marginBottom: 10,
  },
  errorText: { color: '#FF8A8A', fontSize: 11, fontWeight: '700' },
});
