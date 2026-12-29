import { DashboardHeader, Filters, BinReadings } from '@/components/Dashboard';
import {StaffForm,BinControls} from '@/components/LocalTools';
import { CleaningReview } from '@/components/CleaningReview';
import { busyInSlot } from '@/lib/models';
import { DevSheet } from '@/components/DevSheet';
import { showDialog } from '@/lib/dialog';
import { USE_MOCK } from '@/lib/api';
import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useStore, Cleaning } from '@/store/useStore';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';

import { StatusBadge } from '@/components/StatusBadge';
import { Colors, Spacing, FontSize, FontWeight, Radius } from '@/lib/theme';
import { toast } from '@/lib/toast';

export default function WardenScreen() {
  const { leaders, loadRoster, bins, cleanings, fetchGlobalData, simulateBins, updateCleaningStatus } = useStore();
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab,  setActiveTab]  = useState<'requests' | 'bins'>('requests');
  const [modalReq,   setModalReq]   = useState<Cleaning | null>(null);
  const [loadingId,  setLoadingId]  = useState<string | null>(null);
  const [simulating, setSimulating] = useState(false);

  useEffect(() => {
    fetchGlobalData();
    if (USE_MOCK) return;
    const t = setInterval(fetchGlobalData, 10000);
    return () => clearInterval(t);
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true); await fetchGlobalData(); setRefreshing(false);
  }, []);

  const handleSimulate = async () => {
    setSimulating(true); const result = await simulateBins(); setSimulating(false);
    if (!result.success) return toast.error(result.error);
    toast.success('Simulated bin levels updated.');
  };

  const handleAllot = async (leaderId: string) => {
    if (!leaderId.trim()) { toast.error('Select a staff leader'); return; }
    if (!modalReq) return;
    setLoadingId(modalReq._id);
    const result = await updateCleaningStatus(modalReq._id, 'Allotted', leaderId.trim());
    setLoadingId(null);
    if (!result.success) return toast.error(result.error);
    toast.success(`Staff assigned to Room ${modalReq.roomNumber}!`);
    setModalReq(null);
  };

  const handleReject = (req: Cleaning) => {
    showDialog('Reject Request', `Reject cleaning for Room ${req.roomNumber}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Reject', style: 'destructive', onPress: async () => {
          setLoadingId(req._id);
          const result = await updateCleaningStatus(req._id, 'Rejected');
          setLoadingId(null);
          if (!result.success) return toast.error(result.error);
          toast.success('Request rejected');
        }
      },
    ]);
  };

  const [queue,setQueue]=useState<'Open'|'Dispatch'|'Verify'|'History'>('Open');
  const activeReqs = cleanings.filter(c=>{
    if(queue==='Dispatch')return c.status==='Pending';
    if(queue==='Verify')return c.status==='Feedback Provided';
    return (queue==='History')===['Rejected','Completed'].includes(c.status);
  });
  const pendingCount = cleanings.filter(c => c.status === 'Pending').length;
  const needsAction = pendingCount + cleanings.filter(c=>c.status==='Feedback Provided').length;
  const allottedCount = cleanings.filter(c => ['Allotted', 'Review Needed', 'Feedback Provided'].includes(c.status)).length;
  const criticalBins = bins.filter(b => b.capacityLevel >= 80);

  return (
    <View style={styles.root}>
      <LinearGradient colors={['#09090b', '#0d0e1a', '#09090b']} style={StyleSheet.absoluteFill} />

      {/* Nav */}
      <DashboardHeader title="Warden Control" icon="shield-checkmark" color="#c084fc" />

      <View style={styles.statsRow}>
        <View style={styles.statItem}><Text style={[styles.statVal, { color: Colors.accent }]}>{pendingCount}</Text><Text style={styles.statLbl}>Pending</Text></View>
        <View style={styles.statDiv} />
        <View style={styles.statItem}><Text style={[styles.statVal, { color: Colors.primary }]}>{allottedCount}</Text><Text style={styles.statLbl}>In progress</Text></View>
        <View style={styles.statDiv} />
        <View style={styles.statItem}><Text style={[styles.statVal, { color: criticalBins.length > 0 ? Colors.danger : Colors.textMuted }]}>{criticalBins.length}</Text><Text style={styles.statLbl}>Critical bins</Text></View>
        <View style={styles.statDiv} />
        <View style={styles.statItem}><Text style={[styles.statVal, { color: Colors.textSecondary }]}>{cleanings.length}</Text><Text style={styles.statLbl}>Total</Text></View>
      </View>

      {/* Tabs */}
      <View style={styles.tabBar}>
        <TouchableOpacity accessibilityRole="tab" accessibilityState={{selected:activeTab==='requests'}} style={[styles.tab, activeTab === 'requests' && styles.tabActive]} onPress={() => setActiveTab('requests')}>
          <Ionicons name="list-outline" size={15} color={activeTab === 'requests' ? Colors.purple : Colors.textMuted} />
          <Text style={[styles.tabTxt, activeTab === 'requests' && { color: Colors.purple }]}>Requests</Text>
          {needsAction > 0 && <View style={[styles.badge, { backgroundColor: Colors.accent }]}><Text style={styles.badgeTxt}>{needsAction}</Text></View>}
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="tab" accessibilityState={{selected:activeTab==='bins'}} style={[styles.tab, activeTab === 'bins' && styles.tabActive]} onPress={() => setActiveTab('bins')}>
          <Ionicons name="radio-outline" size={15} color={activeTab === 'bins' ? Colors.purple : Colors.textMuted} />
          <Text style={[styles.tabTxt, activeTab === 'bins' && { color: Colors.purple }]}>IoT Bins</Text>
          {criticalBins.length > 0 && <View style={[styles.badge, { backgroundColor: Colors.danger }]}><Text style={styles.badgeTxt}>{criticalBins.length}</Text></View>}
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.purple} />}>

        {activeTab === 'requests' && (
          <>
            {!USE_MOCK&&<StaffForm/>}
            <Filters items={['Open','Dispatch','Verify','History'] as const} value={queue} select={setQueue}/>
            {activeReqs.length === 0 ? (
              <View style={styles.emptyState}>
                <Ionicons name="checkmark-circle-outline" size={52} color={Colors.primary} />
                <Text style={styles.emptyTitle}>No matching requests</Text>
                <Text style={styles.emptyDesc}>Select Open for ongoing jobs or History for closed requests.</Text>
              </View>
            ) : (
              activeReqs.map(req => {
                const hName = typeof req.hostellerId === 'object' ? req.hostellerId?.name : 'Student';
                return (
                  <Card key={req._id} style={[styles.reqCard, req.status === 'Allotted' && { borderColor: Colors.primaryDim }]}>
                    <View style={styles.reqTop}>
                      <View style={styles.reqRoomRow}>
                        <Ionicons name="bed-outline" size={15} color={Colors.textMuted} />
                        <Text style={styles.reqRoom}>Room {req.roomNumber}</Text>
                      </View>
                      <StatusBadge status={req.status} />
                    </View>
                    <View style={styles.reqMeta}>
                      <View style={styles.reqMetaItem}><Ionicons name="person-outline" size={12} color={Colors.textMuted} /><Text style={styles.reqMetaTxt}>{hName}</Text></View>
                      <View style={styles.reqMetaItem}><Ionicons name="calendar-outline" size={12} color={Colors.textMuted} /><Text style={styles.reqMetaTxt}>{req.date}</Text></View>
                    </View>
                    <View style={styles.reqMetaItem}>
                      <Ionicons name="time-outline" size={12} color={Colors.textMuted} />
                      <Text style={styles.reqMetaTxt}>{req.slot}</Text>
                    </View>
                    {req.assignedStaff && (
                      <View style={styles.staffRow}>
                        <Ionicons name="person-circle-outline" size={14} color={Colors.primary} />
                        <Text style={styles.staffTxt}>Staff: {req.assignedStaff}</Text>
                      </View>
                    )}
                    <CleaningReview request={req} />
                    {USE_MOCK && req.status === 'Allotted' && !req.leaderId && (
                      <Button size="sm" onPress={() => setModalReq(req)}><Text style={{color:'white'}}>Link to Batch</Text></Button>
                    )}
                    {req.status === 'Pending' && (
                      <View style={styles.reqActions}>
                        <Button variant="danger" size="sm" onPress={() => handleReject(req)}
                          isLoading={loadingId === req._id} style={{ flex: 1 }}>
                          <Text style={{ color: Colors.danger, fontSize: FontSize.sm, fontWeight: FontWeight.semibold }}>Reject</Text>
                        </Button>
                        <Button size="sm" onPress={async () => {const result=await loadRoster(req);if(result.success)setModalReq(req);else toast.error(result.error)}}
                          isLoading={loadingId === req._id} style={{ flex: 2 }}>
                          <Text style={{ color: '#fff', fontSize: FontSize.sm, fontWeight: FontWeight.semibold }}>Dispatch Batch</Text>
                        </Button>
                      </View>
                    )}
                  </Card>
                );
              })
            )}
          </>
        )}

        {activeTab === 'bins' && (
          <Card style={styles.binsCard}>
            {!USE_MOCK&&<BinControls/>}
            <View style={styles.binsHeader}>
              <Text style={styles.binsTitle}>{USE_MOCK ? "Simulated bins" : "Simulated bins · API"}</Text>
              {USE_MOCK && <Button variant="ghost" size="sm" onPress={handleSimulate} isLoading={simulating}
                style={{ paddingHorizontal: 10, paddingVertical: 5, minHeight: 44, borderRadius: Radius.md }}>
                <Text style={{ color: Colors.textSecondary, fontSize: FontSize.xs }}>Simulate</Text>
              </Button>}
            </View>
            {criticalBins.length > 0 && (
              <View style={styles.alertBanner}>
                <Ionicons name="warning-outline" size={16} color={Colors.danger} />
                <Text style={styles.alertTxt}>{criticalBins.length} bin{criticalBins.length > 1 ? 's' : ''} at or above 80% in this simulation.</Text>
              </View>
            )}
            <BinReadings bins={bins}/>
          </Card>
        )}
      </ScrollView>

      {/* Allot Staff Modal */}
      <DevSheet visible={!!modalReq} onClose={() => setModalReq(null)}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Ionicons name="person-add-outline" size={22} color={Colors.purple} />
              <Text style={styles.modalTitle}>Allot Staff Member</Text>
            </View>
            <Text style={styles.modalSub}>
              Assigning to Room {modalReq?.roomNumber} | {modalReq?.slot}
            </Text>
            <>
              <Text style={styles.modalSub}>{modalReq?.date} · {USE_MOCK?'Local demo':'Development server'}</Text>
              {!leaders.length&&<Text style={styles.modalSub}>Register a staff leader first.</Text>}
              {leaders.map(({id,name,batch,available}) => {
                const busy = available===false || (modalReq && busyInSlot(cleanings,id,modalReq));
                const match = modalReq?.slot.startsWith(batch.shift);
                return (
                  <TouchableOpacity key={id} accessibilityRole="button" disabled={!!busy || loadingId !== null}
                    onPress={() => handleAllot(id)}
                    style={{padding:16,gap:5,borderRadius:18,borderWidth:1,borderColor:Colors.border,backgroundColor:'#202026',opacity:busy ? 0.6 : 1}}>
                    <Text style={{color:'white',fontSize:16,fontWeight:'600'}}>{batch.label} ({batch.shift})</Text>
                    <Text style={{color:Colors.purple}}>Leader: {name} (Lead)</Text>
                    <Text style={{color:Colors.textSecondary}}>{batch.workers} workers</Text>
                    <Text style={{textAlign:'right',color:busy ? Colors.accent : Colors.primary}}>
                      {busy ? 'Busy for this slot' : match ? 'Matching shift · Tap to dispatch' : 'Other shift · Tap to dispatch'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
              <Button variant="ghost" onPress={() => setModalReq(null)}><Text style={{color:'white'}}>Cancel</Text></Button>
            </>
          </View>
      </DevSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root:        { flex: 1, backgroundColor: Colors.background },
  statsRow:    { flexDirection: 'row', alignItems: 'center', paddingVertical: Spacing.md, paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: Colors.border },
  statItem:    { flex: 1, alignItems: 'center', gap: 2 },
  statVal:     { fontSize: FontSize.xxl, fontWeight: FontWeight.black },
  statLbl:     { fontSize: 12, color: Colors.textMuted, textAlign: 'center' },
  statDiv:     { width: 1, height: 28, backgroundColor: Colors.border },
  tabBar:      { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: Colors.border },
  tab:         { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 13 },
  tabActive:   { borderBottomWidth: 2, borderBottomColor: Colors.purple },
  tabTxt:      { flexShrink: 1, fontSize: FontSize.sm, color: Colors.textMuted, fontWeight: FontWeight.medium },
  badge:       { borderRadius: 10, minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  badgeTxt:    { color: '#111', fontSize: 11, fontWeight: FontWeight.bold },
  content:     { padding: 16, gap: Spacing.md, paddingBottom: 50 },
  emptyState:  { alignItems: 'center', gap: 10, paddingVertical: 60 },
  emptyTitle:  { fontSize: FontSize.xl, fontWeight: FontWeight.bold, color: Colors.textPrimary },
  emptyDesc:   { fontSize: FontSize.md, color: Colors.textMuted, textAlign: 'center' },
  reqCard:     { gap: Spacing.sm },
  reqTop:      { flexWrap: 'wrap', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  reqRoomRow:  { flexDirection: 'row', alignItems: 'center', gap: 6 },
  reqRoom:     { flexShrink: 1, fontSize: FontSize.lg, fontWeight: FontWeight.bold, color: Colors.textPrimary },
  reqMeta:     { flexWrap: 'wrap', flexDirection: 'row', gap: Spacing.md },
  reqMetaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  reqMetaTxt:  { fontSize: FontSize.sm, color: Colors.textMuted },
  staffRow:    { flexDirection: 'row', alignItems: 'center', gap: 5 },
  staffTxt:    { flexShrink: 1, fontSize: FontSize.sm, color: Colors.primary },
  reqActions:  { flexDirection: 'row', gap: 8, marginTop: 4 },
  binsCard:    { gap: Spacing.md },
  binsHeader:  { flexWrap: 'wrap', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  binsTitle:   { fontSize: FontSize.md, fontWeight: FontWeight.semibold, color: Colors.textPrimary },
  alertBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: Colors.dangerDim, borderRadius: Radius.md, padding: Spacing.md, borderWidth: 1, borderColor: 'rgba(239,68,68,0.3)' },
  alertTxt:    { flexShrink: 1, fontSize: FontSize.sm, color: Colors.danger, flex: 1, lineHeight: 18 },
  modalSheet:  { backgroundColor: Colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 18, paddingBottom: 44, gap: Spacing.md, borderWidth: 1, borderColor: Colors.border },
  modalHandle: { width: 36, height: 4, borderRadius: 2, backgroundColor: Colors.surfaceLight, alignSelf: 'center', marginBottom: 4 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  modalTitle:  { fontSize: FontSize.xl, fontWeight: FontWeight.bold, color: Colors.textPrimary },
  modalSub:    { fontSize: FontSize.sm, color: Colors.textMuted },
  modalActions:{ flexDirection: 'row', gap: 10 },
});
