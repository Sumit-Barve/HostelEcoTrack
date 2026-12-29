import { DashboardHeader, FoodDescription } from '@/components/Dashboard';
import {Points} from '@/components/LocalTools';
import {PickupDetails,ReservationButton,BookingCard} from '@/components/MarketTools';
import { DevSheet } from '@/components/DevSheet';
import { USE_MOCK } from '@/lib/api';
import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, TextInput } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import QRCode from 'react-native-qrcode-svg';
import { useStore, FoodItem } from '@/store/useStore';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { StatusBadge } from '@/components/StatusBadge';
import { Colors, Spacing, FontSize, FontWeight, Radius } from '@/lib/theme';
import { toast } from '@/lib/toast';


export default function NonHostellerScreen() {
  const { foodItems, receipts, bookings, fetchGlobalData, reserveFood } = useStore();
  const bookingCount=USE_MOCK?bookings.length:receipts.length;
  const [refreshing, setRefreshing] = useState(false);
  const [search,     setSearch]     = useState('');
  const [activeTab,  setActiveTab]  = useState<'browse' | 'bookings'>('browse');
  const [qrModal,    setQrModal]    = useState<{ token: string; title: string; price: number } | null>(null);
  const [loadingId,  setLoadingId]  = useState<string | null>(null);

  useEffect(() => { fetchGlobalData(); }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true); await fetchGlobalData(); setRefreshing(false);
  }, []);

  const handleReserve = async (item: FoodItem) => {
    setLoadingId(item._id);
    const result = await reserveFood(item);
    setLoadingId(null);
    if (!result.success) return toast.error(result.error);
    if (result.token) setQrModal({ token:result.token, title:item.title, price:item.price });
  };

  const availableFood = foodItems
    .filter(f => f.status === 'Available')
    .filter(f =>
      !search.trim() ||
      f.title.toLowerCase().includes(search.trim().toLowerCase()) ||
      f.description.toLowerCase().includes(search.trim().toLowerCase())
    );

  return (
    <View style={styles.root}>
      <LinearGradient colors={['#09090b', '#1a0e0a', '#09090b']} style={StyleSheet.absoluteFill} />

      {/* Nav */}
      <DashboardHeader title="Campus Eats" icon="fast-food" color="#fb7185" />

      <View style={styles.statsRow}>
        <View style={styles.statItem}><Text style={[styles.statVal, { color: Colors.rose }]}>{foodItems.filter(f => f.status === 'Available').length}</Text><Text style={styles.statLbl}>Available</Text></View>
        <View style={styles.statDiv} />
        <View style={styles.statItem}><Text style={[styles.statVal, { color: Colors.primary }]}>{bookingCount}</Text><Text style={styles.statLbl}>My Bookings</Text></View>
        <View style={styles.statDiv} />
        <View style={styles.statItem}><Text style={[styles.statVal, { color: Colors.accent }]}>{foodItems.filter(f => f.price === 0 && f.status === 'Available').length}</Text><Text style={styles.statLbl}>Free Items</Text></View>
      </View>

      {/* Tabs */}
      <View style={styles.tabBar}>
        <TouchableOpacity accessibilityRole="tab" accessibilityState={{selected:activeTab==='browse'}} style={[styles.tab, activeTab === 'browse' && styles.tabActive]} onPress={() => setActiveTab('browse')}>
          <Ionicons name="search-outline" size={15} color={activeTab === 'browse' ? Colors.rose : Colors.textMuted} />
          <Text style={[styles.tabTxt, activeTab === 'browse' && { color: Colors.rose }]}>Marketplace</Text>
          {availableFood.length > 0 && <View style={[styles.badge, { backgroundColor: Colors.rose }]}><Text style={styles.badgeTxt}>{foodItems.filter(f => f.status === 'Available').length}</Text></View>}
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="tab" accessibilityState={{selected:activeTab==='bookings'}} style={[styles.tab, activeTab === 'bookings' && styles.tabActive]} onPress={() => setActiveTab('bookings')}>
          <Ionicons name="receipt-outline" size={15} color={activeTab === 'bookings' ? Colors.rose : Colors.textMuted} />
          <Text style={[styles.tabTxt, activeTab === 'bookings' && { color: Colors.rose }]}>My Bookings</Text>
          {bookingCount > 0 && <View style={[styles.badge, { backgroundColor: Colors.primary }]}><Text style={styles.badgeTxt}>{bookingCount}</Text></View>}
        </TouchableOpacity>
      </View>

      {/* Search (browse tab only) */}
      {activeTab === 'browse' && (
        <View style={styles.searchWrap}>
          <Ionicons name="search-outline" size={16} color={Colors.textMuted} />
          <TextInput style={styles.searchInput} placeholder="Search food items…"
            placeholderTextColor={Colors.textMuted} value={search} onChangeText={setSearch} />
          {search.length > 0 && (
            <TouchableOpacity accessibilityLabel="Clear search" accessibilityRole="button" hitSlop={10} onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={16} color={Colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>
      )}

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.rose} />}>
        {activeTab==='bookings'&&<Points/>}

        {/* ── Browse Tab ──────────────────────────────────────── */}
        {activeTab === 'browse' && (
          <>
            {availableFood.length === 0 ? (
              <View style={styles.emptyState}>
                <Ionicons name="fast-food-outline" size={52} color={Colors.textMuted} />
                <Text style={styles.emptyTitle}>{search ? 'No results' : 'Nothing available'}</Text>
                <Text style={styles.emptyDesc}>{search ? `No food matches "${search}"` : 'Check back soon — mess admins post fresh listings every meal time.'}</Text>
              </View>
            ) : (
              availableFood.map(item => {
                const adminName = typeof item.messAdminId === 'object' ? item.messAdminId?.name : 'Mess Admin';
                return (
                  <Card key={item._id} style={styles.foodCard}>
                    <LinearGradient colors={['#13372d','#162323']} style={styles.foodGrad}>
                      <Ionicons name="restaurant-outline" size={24} color={Colors.primaryLight}/>
                      <View style={styles.pricePill}>
                        <Text style={styles.priceTxt}>{item.price === 0 ? 'Free' : `₹${item.price}`}</Text>
                      </View>
                    </LinearGradient>
                    {/* Body */}
                    <View style={styles.foodBody}>
                      <Text style={styles.foodTitle}>{item.title}</Text>
                      <FoodDescription description={item.description}/>
                      <View style={styles.foodMeta}>
                        <View style={styles.foodMetaItem}><Ionicons name="person-outline" size={11} color={Colors.textMuted} /><Text style={styles.foodMetaTxt}>{adminName}</Text></View>
                        <View style={styles.foodMetaItem}><Ionicons name="time-outline" size={11} color={Colors.textMuted} /><Text style={styles.foodMetaTxt}>{USE_MOCK?'One booking per listing':'Open for booking'}</Text></View>
                      </View>
                      {!USE_MOCK?<><PickupDetails item={item}/><ReservationButton item={item} onBooked={()=>setActiveTab('bookings')}/></>:<Button disabled={loadingId !== null} onPress={() => handleReserve(item)} isLoading={loadingId === item._id}
                        style={styles.reserveBtn}>
                        <Text style={{ color: '#fff', fontWeight: FontWeight.semibold, fontSize: FontSize.sm }}>Reserve Now</Text>
                      </Button>}
                    </View>
                  </Card>
                );
              })
            )}
          </>
        )}

        {/* ── Bookings Tab ────────────────────────────────────── */}
        {activeTab === 'bookings' && (
          <>
            {bookingCount === 0 ? (
              <View style={styles.emptyState}>
                <Ionicons name="receipt-outline" size={52} color={Colors.textMuted} />
                <Text style={styles.emptyTitle}>No bookings yet</Text>
                <Text style={styles.emptyDesc}>Reserve food from the marketplace and your QR passes will appear here.</Text>
                <Button onPress={() => setActiveTab('browse')} style={{ marginTop: Spacing.md }} variant="outline">
                  <Text style={{ color: Colors.textSecondary, fontWeight: FontWeight.semibold }}>Browse Food</Text>
                </Button>
              </View>
            ) : (
              !USE_MOCK?receipts.map(b=><BookingCard key={b._id} receipt={b}/>):bookings.map(b => (
                <Card key={b._id + b.token} accent style={styles.bookingCard}>
                  <View style={styles.bookingHeader}>
                    <View style={styles.bookingInfo}>
                      <Text style={styles.bookingTitle}>{b.title}</Text>
                      <Text style={styles.bookingPrice}>{b.price === 0 ? 'FREE' : `₹${b.price}`}</Text>
                    </View>
                    <StatusBadge status="Reserved" />
                  </View>
                  {/* QR Code */}
                  <View style={styles.qrWrap}>
                    <QRCode value={b.token} size={120} color="#111" backgroundColor="#fff" quietZone={10} />
                  </View>
                  <View style={styles.tokenRow}>
                    <Text style={styles.tokenLabel}>Booking Token</Text>
                    <Text style={styles.tokenValue}>{b.token}</Text>
                  </View>
                  <Text style={styles.qrHint}>Demo token only. Cannot be redeemed.</Text>
                </Card>
              ))
            )}
          </>
        )}
      </ScrollView>

      {/* ── QR Success Modal ─────────────────────────────────── */}
      <DevSheet visible={!!qrModal} onClose={() => setQrModal(null)}>
          <View style={styles.qrSheet}>
            <View style={styles.modalHandle} />
            {/* Success icon */}
            <View style={styles.successIcon}>
              <Ionicons name="checkmark-circle" size={40} color={Colors.primary} />
            </View>
            <Text style={styles.qrTitle}>Booking Confirmed!</Text>
            <Text style={styles.qrSub}>
              You've reserved{' '}
              <Text style={{ color: Colors.accent, fontWeight: FontWeight.bold }}>{qrModal?.title}</Text>
              {qrModal?.price === 0 ? ' for free' : ` for ₹${qrModal?.price}`}
            </Text>
            {/* QR */}
            <View style={styles.qrBox}>
              {qrModal && (
                <QRCode value={qrModal.token} size={180} color="#111" backgroundColor="#fff" quietZone={10} />
              )}
            </View>
            {/* Token */}
            <View style={styles.tokenPill}>
              <Text style={styles.tokenPillTxt}>{qrModal?.token}</Text>
            </View>
            <Text style={styles.qrInstruction}>Demo token only. Cannot be redeemed.</Text>
            <View style={styles.qrActions}>
              <Button variant="ghost" onPress={() => setQrModal(null)} style={{ flex: 1 }}>
                <Text style={{ color: Colors.textSecondary, fontWeight: FontWeight.semibold }}>Dismiss</Text>
              </Button>
              <Button onPress={() => { setQrModal(null); setActiveTab('bookings'); }} style={{ flex: 2 }}>
                <Text style={{ color: '#fff', fontWeight: FontWeight.semibold }}>View All Bookings</Text>
              </Button>
            </View>
          </View>
      </DevSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root:          { flex: 1, backgroundColor: Colors.background },
  statsRow:      { flexDirection: 'row', alignItems: 'center', paddingVertical: Spacing.md, paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: Colors.border },
  statItem:      { flex: 1, alignItems: 'center', gap: 2 },
  statVal:       { fontSize: FontSize.xxl, fontWeight: FontWeight.black },
  statLbl:       { textAlign: 'center', fontSize: 12, color: Colors.textMuted },
  statDiv:       { width: 1, height: 28, backgroundColor: Colors.border },
  tabBar:        { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: Colors.border },
  tab:           { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 13 },
  tabActive:     { borderBottomWidth: 2, borderBottomColor: Colors.rose },
  tabTxt:        { flexShrink: 1, fontSize: FontSize.sm, color: Colors.textMuted, fontWeight: FontWeight.medium },
  badge:         { borderRadius: 10, minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  badgeTxt:      { color: '#111', fontSize: 11, fontWeight: FontWeight.bold },
  searchWrap:    { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: Spacing.lg, marginVertical: Spacing.md, backgroundColor: Colors.surface, borderRadius: Radius.full, paddingHorizontal: Spacing.md, paddingVertical: 10, borderWidth: 1, borderColor: Colors.border },
  searchInput:   { flex: 1, color: Colors.textPrimary, fontSize: FontSize.md },
  content:       { padding: 16, gap: Spacing.md, paddingBottom: 50 },
  emptyState:    { alignItems: 'center', gap: 10, paddingVertical: 60 },
  emptyTitle:    { fontSize: FontSize.xl, fontWeight: FontWeight.bold, color: Colors.textPrimary },
  emptyDesc:     { fontSize: FontSize.md, color: Colors.textMuted, textAlign: 'center', lineHeight: 22 },
  foodCard:      { padding: 0, overflow: 'hidden' },
  foodGrad:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: Spacing.md },
  pricePill:     { backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: Radius.full, paddingHorizontal: 10, paddingVertical: 5 },
  priceTxt:      { color: '#fff', fontSize: FontSize.sm, fontWeight: FontWeight.bold },
  foodBody:      { padding: Spacing.md, gap: 8 },
  foodTitle:     { fontSize: FontSize.lg, fontWeight: FontWeight.bold, color: Colors.textPrimary },
  foodMeta:      { flexWrap: 'wrap', flexDirection: 'row', gap: Spacing.md },
  foodMetaItem:  { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 4 },
  foodMetaTxt:   { flexShrink: 1, fontSize: FontSize.xs, color: Colors.textMuted },
  reserveBtn:    { borderRadius: Radius.lg, marginTop: 4 },
  bookingCard:   { gap: Spacing.md },
  bookingHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  bookingInfo:   { flex: 1, gap: 3 },
  bookingTitle:  { fontSize: FontSize.lg, fontWeight: FontWeight.bold, color: Colors.textPrimary },
  bookingPrice:  { fontSize: FontSize.sm, color: Colors.accent },
  qrWrap:        { alignItems: 'center', paddingVertical: Spacing.sm },
  tokenRow:      { alignItems: 'center', gap: 3 },
  tokenLabel:    { fontSize: FontSize.xs, color: Colors.textMuted },
  tokenValue:    { fontSize: FontSize.md, fontWeight: FontWeight.bold, color: Colors.primary, letterSpacing: 2 },
  qrHint:        { fontSize: FontSize.xs, color: Colors.textMuted, textAlign: 'center', lineHeight: 17 },
  qrSheet:       { backgroundColor: Colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: Spacing.xl, paddingBottom: 48, alignItems: 'center', gap: Spacing.sm, borderWidth: 1, borderColor: Colors.border },
  modalHandle:   { width: 36, height: 4, borderRadius: 2, backgroundColor: Colors.surfaceLight, alignSelf: 'center', marginBottom: 8 },
  successIcon:   { width: 70, height: 70, borderRadius: 35, backgroundColor: Colors.primaryDim, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  qrTitle:       { fontSize: FontSize.xxl, fontWeight: FontWeight.black, color: Colors.textPrimary },
  qrSub:         { fontSize: FontSize.md, color: Colors.textMuted, textAlign: 'center', lineHeight: 22 },
  qrBox:         { padding: Spacing.xl, backgroundColor: Colors.surfaceLight, borderRadius: Radius.xl, marginVertical: Spacing.sm, borderWidth: 1, borderColor: Colors.border },
  tokenPill:     { backgroundColor: Colors.primaryDim, borderRadius: Radius.full, paddingHorizontal: Spacing.lg, paddingVertical: 8, borderWidth: 1, borderColor: Colors.primaryGlow },
  tokenPillTxt:  { fontSize: FontSize.md, fontWeight: FontWeight.bold, color: Colors.primary, letterSpacing: 2 },
  qrInstruction: { fontSize: FontSize.sm, color: Colors.textMuted, textAlign: 'center', lineHeight: 20 },
  qrActions:     { flexDirection: 'row', gap: 10, width: '100%' },
});
