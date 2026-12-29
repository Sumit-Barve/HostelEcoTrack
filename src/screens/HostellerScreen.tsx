import { DashboardHeader, Filters, BinReadings } from '@/components/Dashboard';
import {Points} from '@/components/LocalTools';
import { CleaningReview } from '@/components/CleaningReview';
import { DevSheet } from '@/components/DevSheet';
import { BookingSchedule } from '@/components/BookingSchedule';
import { USE_MOCK } from '@/lib/api';
import React, { useEffect, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '@/store/useStore';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { StatusBadge } from '@/components/StatusBadge';
import { Colors, Spacing, FontSize, FontWeight, Radius } from '@/lib/theme';
import { toast } from '@/lib/toast';

import { slots as SLOTS } from '@/lib/models';

export default function HostellerScreen() {
  const { user, bins, cleanings, fetchGlobalData, simulateBins, bookCleaning } = useStore();
  const [refreshing,  setRefreshing]  = useState(false);
  const [activeTab,   setActiveTab]   = useState<'dashboard' | 'requests'>('dashboard');
  const [bookModal,   setBookModal]   = useState(false);
  const [room,        setRoom]        = useState('');
  const [date,        setDate]        = useState('');
  const [slot,        setSlot]        = useState(SLOTS[0]);
  const [booking,     setBooking]     = useState(false);
  const [simulating,  setSimulating]  = useState(false);

  useEffect(() => {
    fetchGlobalData();
    if (USE_MOCK) return;
    const t = setInterval(fetchGlobalData, 10000);
    return () => clearInterval(t);
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchGlobalData();
    setRefreshing(false);
  }, []);

  const handleSimulate = async () => {
    setSimulating(true);
    const result = await simulateBins();
    setSimulating(false);
    if (!result.success) return toast.error(result.error);
    toast.success('Simulated bin levels updated.');
  };

  const handleBook = async () => {
    if (!room.trim()) { toast.error('Enter your room number'); return; }
    if (!date.trim()) { toast.error('Enter a date (e.g. YYYY-MM-DD)'); return; }
    setBooking(true);
    const res = await bookCleaning(room.trim(), date.trim(), slot);
    setBooking(false);
    if (res.success) {
      toast.success('Cleaning request submitted!');
      setBookModal(false); setRoom(''); setDate(''); setSlot(SLOTS[0]); setQueue('All'); setActiveTab('requests');
    } else {
      toast.error(res.error ?? 'Booking failed');
    }
  };

  // Filter cleanings for this user
  const myCleanings = cleanings.filter(c => {
    const hId = typeof c.hostellerId === 'object' ? c.hostellerId?._id : c.hostellerId;
    return hId === user?.id;
  });

  const [queue,setQueue]=useState<'All'|'Active'|'History'>('All');
  const filtered=myCleanings.filter(c=>queue==='All'||(queue==='History')===['Rejected','Completed'].includes(c.status));
  const criticalCount = bins.filter(b => b.capacityLevel >= 80).length;

  return (
    <View style={styles.root}>
      <LinearGradient colors={['#09090b', '#0a1a11', '#09090b']} style={StyleSheet.absoluteFill} />

      {/* ── Navbar ─────────────────────────────────────────────── */}
      <DashboardHeader title="Hosteller Hub" icon="leaf" color="#34d399" />

      <View style={styles.tabBar}>
        <TouchableOpacity accessibilityRole="tab" accessibilityState={{selected:activeTab==='dashboard'}} style={[styles.tab, activeTab === 'dashboard' && styles.tabActive]} onPress={() => setActiveTab('dashboard')}>
          <Ionicons name="grid-outline" size={15} color={activeTab === 'dashboard' ? Colors.primary : Colors.textMuted} />
          <Text style={[styles.tabTxt, activeTab === 'dashboard' && styles.tabTxtActive]}>Dashboard</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="tab" accessibilityState={{selected:activeTab==='requests'}} style={[styles.tab, activeTab === 'requests' && styles.tabActive]} onPress={() => setActiveTab('requests')}>
          <Ionicons name="list-outline" size={15} color={activeTab === 'requests' ? Colors.primary : Colors.textMuted} />
          <Text style={[styles.tabTxt, activeTab === 'requests' && styles.tabTxtActive]}>My Requests</Text>
          {myCleanings.length > 0 && <View style={styles.badge}><Text style={styles.badgeTxt}>{myCleanings.length}</Text></View>}
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}>

        {activeTab === 'dashboard' && (
          <>
            <Points/>
            <Card style={{gap:12}}>
              <Text style={styles.ctaTitle}>Room cleaning</Text>
              <Button onPress={()=>setBookModal(true)}>Book Room Cleaning</Button>
              <Button variant="ghost" onPress={()=>setActiveTab('requests')}>
                {'My Requests · '+myCleanings.filter(c=>c.status==='Review Needed').length+' to review'}
              </Button>
            </Card>
            <Card style={{gap:16}}>
              <Text style={styles.binsTitle}>Simulated bins</Text>
              {criticalCount>0&&<Text accessibilityRole="alert" style={{color:Colors.textDanger}}>{criticalCount} at or above 80% capacity</Text>}
              <BinReadings bins={bins}/>
              {USE_MOCK&&<Button variant="ghost" size="sm" onPress={handleSimulate} isLoading={simulating}>Simulate IoT</Button>}
            </Card>
          </>
        )}

        {activeTab === 'requests' && (
          <>
            <View style={styles.reqsHeader}>
              <Text style={styles.reqsTitle}>Cleaning requests</Text>
              <Button size="sm" onPress={() => setBookModal(true)} style={{ borderRadius: Radius.lg }}>
                <Ionicons name="add" size={14} color="#fff" />
                <Text style={{ color: '#fff', fontSize: FontSize.xs, fontWeight: FontWeight.semibold }}> New</Text>
              </Button>
            </View>
            <Filters items={['All','Active','History'] as const} value={queue} select={setQueue}/>
            {filtered.length === 0 ? (
              <View style={styles.emptyState}>
                <Ionicons name="sparkles-outline" size={44} color={Colors.textMuted} />
                <Text style={styles.emptyTitle}>No matching requests</Text>
                <Text style={styles.emptyDesc}>Select All to see every request or tap New to book.</Text>
              </View>
            ) : (
              filtered.map(req => (
                <Card key={req._id} style={[styles.reqCard, req.status === 'Allotted' && { borderColor: Colors.primaryDim }]}>
                  <View style={styles.reqTop}>
                    <View style={styles.reqRoomRow}>
                      <Ionicons name="bed-outline" size={15} color={Colors.textMuted} />
                      <Text style={styles.reqRoom}>Room {req.roomNumber}</Text>
                    </View>
                    <StatusBadge status={req.status} />
                  </View>
                  <View style={styles.reqMeta}>
                    <View style={styles.reqMetaItem}><Ionicons name="calendar-outline" size={12} color={Colors.textMuted} /><Text style={styles.reqMetaTxt}>{req.date}</Text></View>
                    <View style={styles.reqMetaItem}><Ionicons name="time-outline" size={12} color={Colors.textMuted} /><Text style={styles.reqMetaTxt}>{req.slot}</Text></View>
                  </View>
                  {req.assignedStaff && (
                    <View style={styles.staffRow}>
                      <Ionicons name="person-circle-outline" size={14} color={Colors.primary} />
                      <Text style={styles.staffTxt}>Assigned: {req.assignedStaff}</Text>
                    </View>
                  )}
                  {req.status==='Pending'&&<Text style={styles.reqMetaTxt}>Waiting for warden dispatch</Text>}
                  {req.status==='Feedback Provided'&&<Text style={styles.reqMetaTxt}>Awaiting warden verification</Text>}
                  <CleaningReview request={req} />
                </Card>
              ))
            )}
          </>
        )}
      </ScrollView>

      {/* ── Book Cleaning Modal ─────────────────────────────────── */}
      <DevSheet visible={bookModal} onClose={() => setBookModal(false)}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>Schedule Room Cleaning</Text>
            <Text style={styles.modalSub}>Fill in the details to dispatch a request</Text>
            <View style={styles.modalForm}>
              <Input label="Room Number" value={room} onChangeText={setRoom} placeholder="e.g. 204" autoCapitalize="characters" />
              <BookingSchedule date={date} setDate={setDate} slot={slot} setSlot={setSlot}/>
              <View style={styles.modalActions}>
                <Button variant="ghost" onPress={() => setBookModal(false)} style={{ flex: 1 }}>
                  <Text style={{ color: Colors.textSecondary, fontWeight: FontWeight.semibold }}>Cancel</Text>
                </Button>
                <Button onPress={handleBook} isLoading={booking} style={{ flex: 2 }}>
                  <Text style={{ color: '#fff', fontWeight: FontWeight.semibold }}>Confirm Booking</Text>
                </Button>
              </View>
            </View>
          </View>
      </DevSheet>


    </View>
  );
}

const styles = StyleSheet.create({
  root:           { flex: 1, backgroundColor: Colors.background },
  tabBar:         { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: Colors.border },
  tab:            { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 13 },
  tabActive:      { borderBottomWidth: 2, borderBottomColor: Colors.primary },
  tabTxt:         { flexShrink: 1, fontSize: FontSize.sm, color: Colors.textMuted, fontWeight: FontWeight.medium },
  tabTxtActive:   { color: Colors.primary },
  badge:          { backgroundColor: Colors.accent, borderRadius: 10, minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  badgeTxt:       { color: '#111', fontSize: 11, fontWeight: FontWeight.bold },
  content:        { padding: 16, gap: Spacing.md, paddingBottom: 50 },
  binsTitle:      { fontSize: FontSize.md, fontWeight: FontWeight.semibold, color: Colors.textPrimary },
  ctaTitle:       { fontSize: FontSize.md, fontWeight: FontWeight.semibold, color: Colors.textPrimary },
  reqsHeader:     { flexWrap: 'wrap', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  reqsTitle:      { flexShrink: 1, fontSize: FontSize.lg, fontWeight: FontWeight.bold, color: Colors.textPrimary },
  emptyState:     { alignItems: 'center', gap: 10, paddingVertical: 50 },
  emptyTitle:     { fontSize: FontSize.xl, fontWeight: FontWeight.bold, color: Colors.textPrimary },
  emptyDesc:      { fontSize: FontSize.md, color: Colors.textMuted, textAlign: 'center' },
  reqCard:        { gap: Spacing.sm },
  reqTop:         { flexWrap: 'wrap', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  reqRoomRow:     { flexDirection: 'row', alignItems: 'center', gap: 6 },
  reqRoom:        { flexShrink: 1, fontSize: FontSize.lg, fontWeight: FontWeight.bold, color: Colors.textPrimary },
  reqMeta:        { flexWrap: 'wrap', flexDirection: 'row', gap: Spacing.md },
  reqMetaItem:    { flexDirection: 'row', alignItems: 'center', gap: 4 },
  reqMetaTxt:     { fontSize: FontSize.sm, color: Colors.textMuted },
  staffRow:       { flexDirection: 'row', alignItems: 'center', gap: 5 },
  staffTxt:       { flexShrink: 1, fontSize: FontSize.sm, color: Colors.primary },
  modalSheet:     { backgroundColor: Colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 18, paddingBottom: 44, gap: Spacing.sm, borderWidth: 1, borderColor: Colors.border },
  modalHandle:    { width: 36, height: 4, borderRadius: 2, backgroundColor: Colors.surfaceLight, alignSelf: 'center', marginBottom: 8 },
  modalTitle:     { fontSize: FontSize.xl, fontWeight: FontWeight.bold, color: Colors.textPrimary },
  modalSub:       { fontSize: FontSize.sm, color: Colors.textMuted, marginBottom: 4 },
  modalForm:      { gap: Spacing.md },
  modalActions:   { flexDirection: 'row', gap: 10, marginTop: 4 },
});
