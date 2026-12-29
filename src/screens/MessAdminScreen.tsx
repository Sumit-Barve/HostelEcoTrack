import { DashboardHeader, FoodDescription } from '@/components/Dashboard';
import {Redeem,PickupFields,PickupDetails,initialPickup,parsePickup} from '@/components/MarketTools';
import { DevSheet } from '@/components/DevSheet';
import { showDialog } from '@/lib/dialog';
import { parsePrice } from '@/lib/models';
import { USE_MOCK } from '@/lib/api';
import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useStore, FoodItem } from '@/store/useStore';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { StatusBadge } from '@/components/StatusBadge';
import { Colors, Spacing, FontSize, FontWeight, Radius } from '@/lib/theme';
import { toast } from '@/lib/toast';

const ACCENT_COLORS = [Colors.primary, Colors.purple, Colors.accent, Colors.rose, '#34d399', '#60a5fa'];

export default function MessAdminScreen() {
  const { foodItems, fetchGlobalData, postFoodItem, deleteFoodItem } = useStore();
  const [refreshing, setRefreshing] = useState(false);
  const [addModal,   setAddModal]   = useState(false);
  const [title,      setTitle]      = useState('');
  const [desc,       setDesc]       = useState('');
  const [price,      setPrice]      = useState('');
  const [editing,setEditing]=useState<FoodItem>();
  const [pickup,setPickup]=useState(()=>initialPickup());
  function openListing(item?:FoodItem){
    setEditing(item);setTitle(item?.title??'');setDesc(item?.description??'');setPrice(item?String(item.price):'');
    setPickup(initialPickup(item));setAddModal(true);
  }
  const [posting,    setPosting]    = useState(false);
  const [activeTab,  setActiveTab]  = useState<'listings' | 'stats'>('listings');

  useEffect(() => { fetchGlobalData(); }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true); await fetchGlobalData(); setRefreshing(false);
  }, []);

  const resetForm = () => { setTitle(''); setDesc(''); setPrice(''); };

  const handlePost = async () => {
    if (!title.trim()) { toast.error('Enter a title'); return; }
    if (desc.trim().length < 10) { toast.error('Description must be at least 10 characters'); return; }
    const priceNum = parsePrice(price);
    if (isNaN(priceNum) || priceNum < 0) { toast.error('Enter a valid price (0 for free)'); return; }
    let details;
    try{if(!USE_MOCK)details=parsePickup(pickup)}catch(error){return toast.error(error instanceof Error?error.message:'Check pickup details.')}
    setPosting(true);
    const res = await postFoodItem(title.trim(), desc.trim(), priceNum,details,editing);
    setPosting(false);
    if (res.success) {
      toast.success(editing?'Listing updated':'Food listing published!');
      setAddModal(false); resetForm();
    } else {
      toast.error(res.error ?? 'Failed to publish');
    }
  };

  const handleDelete = (item: FoodItem) => {
    showDialog('Delete Listing', `Remove "${item.title}" from marketplace?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        const result = await deleteFoodItem(item._id);
        if (!result.success) return toast.error(result.error);
        toast.success('Listing removed');
      }},
    ]);
  };

  const available = foodItems.filter(f => f.status === 'Available');
  const soldOut   = foodItems.filter(f => f.status === 'SoldOut');

  return (
    <View style={styles.root}>
      <LinearGradient colors={['#09090b', '#1a140a', '#09090b']} style={StyleSheet.absoluteFill} />

      {/* Nav */}
      <DashboardHeader title="Food Logistics" icon="restaurant" color="#fbbf24" />

      <View style={styles.statsRow}>
        <View style={styles.statItem}><Text style={[styles.statVal, { color: Colors.accent }]}>{foodItems.length}</Text><Text style={styles.statLbl}>Total Listed</Text></View>
        <View style={styles.statDiv} />
        <View style={styles.statItem}><Text style={[styles.statVal, { color: Colors.primary }]}>{available.length}</Text><Text style={styles.statLbl}>Available</Text></View>
        <View style={styles.statDiv} />
        <View style={styles.statItem}><Text style={[styles.statVal, { color: Colors.textMuted }]}>{soldOut.length}</Text><Text style={styles.statLbl}>Sold Out</Text></View>
      </View>

      {/* Tabs */}
      <View style={styles.tabBar}>
        <TouchableOpacity accessibilityRole="tab" accessibilityState={{selected:activeTab==='listings'}} style={[styles.tab, activeTab === 'listings' && styles.tabActive]} onPress={() => setActiveTab('listings')}>
          <Ionicons name="list-outline" size={15} color={activeTab === 'listings' ? Colors.accent : Colors.textMuted} />
          <Text style={[styles.tabTxt, activeTab === 'listings' && { color: Colors.accent }]}>All Listings</Text>
          {foodItems.length > 0 && <View style={[styles.badge, { backgroundColor: Colors.accent }]}><Text style={styles.badgeTxt}>{foodItems.length}</Text></View>}
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="tab" accessibilityState={{selected:activeTab==='stats'}} style={[styles.tab, activeTab === 'stats' && styles.tabActive]} onPress={() => setActiveTab('stats')}>
          <Ionicons name="stats-chart-outline" size={15} color={activeTab === 'stats' ? Colors.accent : Colors.textMuted} />
          <Text style={[styles.tabTxt, activeTab === 'stats' && { color: Colors.accent }]}>Overview</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.accent} />}>
        <Button onPress={()=>openListing()}>Add food</Button>
        {!USE_MOCK&&<Redeem/>}

        {activeTab === 'listings' && (
          <>
            {foodItems.length === 0 ? (
              <View style={styles.emptyState}>
                <Ionicons name="restaurant-outline" size={52} color={Colors.textMuted} />
                <Text style={styles.emptyTitle}>No listings yet</Text>
                <Text style={styles.emptyDesc}>Post surplus food to help students on campus save food and money.</Text>
                <Button onPress={() => openListing()} style={{ marginTop: Spacing.md }}>
                  <Text style={{ color: '#fff', fontWeight: FontWeight.semibold }}>Create First Listing</Text>
                </Button>
              </View>
            ) : (
              foodItems.map((item, i) => {
                const accentColor = ACCENT_COLORS[i % ACCENT_COLORS.length];
                const adminName = typeof item.messAdminId === 'object' ? item.messAdminId?.name : 'Admin';
                return (
                  <Card key={item._id} style={styles.foodCard}>
                    <View style={[styles.accentBar, { backgroundColor: accentColor }]} />
                    <View style={styles.foodInner}>
                      <View style={styles.foodHeader}>
                        <View style={styles.foodTitleCol}>
                          <Text style={styles.foodTitle}>{item.title}</Text>
                          <StatusBadge status={item.status} />
                        </View>
                        <TouchableOpacity onPress={() => handleDelete(item)} accessibilityLabel={"Delete " + item.title} style={styles.deleteBtn}>
                          <Ionicons name="trash-outline" size={18} color={Colors.textMuted} />
                        </TouchableOpacity>
                      </View>
                      <FoodDescription description={item.description}/>
                      {!USE_MOCK&&<><PickupDetails item={item}/>{item.status==='Available'&&item.quantity===item.remaining&&<Button variant="outline" onPress={()=>openListing(item)}>Edit listing</Button>}</>}
                      <View style={styles.foodFooter}>
                        <View style={[styles.pricePill, { backgroundColor: `${accentColor}20`, borderColor: `${accentColor}40` }]}>
                          <Ionicons name="pricetag-outline" size={12} color={accentColor} />
                          <Text style={[styles.priceText, { color: accentColor }]}>{item.price === 0 ? 'FREE' : `₹${item.price}`}</Text>
                        </View>
                        <Text style={styles.byLine}>by {adminName}</Text>
                      </View>
                    </View>
                  </Card>
                );
              })
            )}
          </>
        )}

        {activeTab === 'stats' && (
          <>
            {/* Donut-style summary */}
            <Card style={styles.summaryCard}>
              <Text style={styles.summaryTitle}>Listing Summary</Text>
              <View style={styles.summaryGrid}>
                {[
                  { label: 'Total', val: foodItems.length, color: Colors.textSecondary },
                  { label: 'Available', val: available.length, color: Colors.primary },
                  { label: 'Sold Out', val: soldOut.length, color: Colors.textMuted },
                  { label: 'Free Items', val: foodItems.filter(f => f.price === 0).length, color: Colors.accent },
                ].map(s => (
                  <View key={s.label} style={styles.summaryItem}>
                    <Text style={[styles.summaryVal, { color: s.color }]}>{s.val}</Text>
                    <Text style={styles.summaryLbl}>{s.label}</Text>
                  </View>
                ))}
              </View>
            </Card>

            <Card style={styles.tipsCard}>
              <View style={styles.tipsHeader}>
                <Ionicons name="bulb-outline" size={18} color={Colors.accent} />
                <Text style={styles.tipsTitle}>Mess Admin Tips</Text>
              </View>
              {[
                'Post surplus food before 30 minutes of meal end time for best reach.',
                'Each demo listing represents a single reservation.',
                'Use a price of zero for free food.',
                'Detailed descriptions with quantity info help students decide faster.',
              ].map((tip, i) => (
                <View key={i} style={styles.tipItem}>
                  <View style={styles.tipDot} />
                  <Text style={styles.tipTxt}>{tip}</Text>
                </View>
              ))}
            </Card>
          </>
        )}
      </ScrollView>

      {/* Add Food Modal */}
      <DevSheet visible={addModal} onClose={() => setAddModal(false)}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{editing?'Edit Food Listing':'Create Food Listing'}</Text>
              <TouchableOpacity onPress={() => { setAddModal(false); resetForm(); }}>
                <Ionicons name="close" size={22} color={Colors.textMuted} />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalSub}>Post surplus food to the campus marketplace</Text>
            <View style={styles.modalForm}>
              <Input label="Food Item Name" value={title} onChangeText={setTitle}
                placeholder="e.g. Dal Chawal" autoCapitalize="words" />
              <Input label="Description (min 10 chars)" value={desc} onChangeText={setDesc}
                placeholder="Describe the food, quantity, freshness, serving size…"
                multiline numberOfLines={3} style={{ minHeight: 80, textAlignVertical: 'top', paddingTop: 12 }}
                autoCapitalize="sentences" />
              <Input label="Price in ₹ (enter 0 for FREE)" value={price} onChangeText={setPrice}
                placeholder="0" keyboardType="numeric" />
              {!USE_MOCK&&<PickupFields form={pickup} setForm={setPickup}/>}
              <View style={styles.modalActions}>
                <Button variant="ghost" onPress={() => { setAddModal(false); resetForm(); }} style={{ flex: 1 }}>
                  <Text style={{ color: Colors.textSecondary, fontWeight: FontWeight.semibold }}>Cancel</Text>
                </Button>
                <Button onPress={handlePost} isLoading={posting} style={{ flex: 2 }}>
                  <Text style={{ color: '#fff', fontWeight: FontWeight.semibold }}>{editing?'Save changes':'Publish Listing'}</Text>
                </Button>
              </View>
            </View>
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
  statLbl:     { textAlign: 'center', fontSize: 12, color: Colors.textMuted },
  statDiv:     { width: 1, height: 28, backgroundColor: Colors.border },
  tabBar:      { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: Colors.border },
  tab:         { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 13 },
  tabActive:   { borderBottomWidth: 2, borderBottomColor: Colors.accent },
  tabTxt:      { flexShrink: 1, fontSize: FontSize.sm, color: Colors.textMuted, fontWeight: FontWeight.medium },
  badge:       { borderRadius: 10, minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  badgeTxt:    { color: '#111', fontSize: 11, fontWeight: FontWeight.bold },
  content:     { padding: 16, gap: Spacing.md, paddingBottom: 50 },
  emptyState:  { alignItems: 'center', gap: 10, paddingVertical: 60 },
  emptyTitle:  { fontSize: FontSize.xl, fontWeight: FontWeight.bold, color: Colors.textPrimary },
  emptyDesc:   { fontSize: FontSize.md, color: Colors.textMuted, textAlign: 'center', lineHeight: 22 },
  foodCard:    { padding: 0, overflow: 'hidden', flexDirection: 'row' },
  accentBar:   { width: 4 },
  foodInner:   { flex: 1, padding: Spacing.md, gap: 7 },
  foodHeader:  { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  foodTitleCol:{ flex: 1, gap: 5 },
  foodTitle:   { fontSize: FontSize.lg, fontWeight: FontWeight.bold, color: Colors.textPrimary },
  deleteBtn:   { padding: 4 },
  foodFooter:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pricePill:   { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: Radius.full, borderWidth: 1 },
  priceText:   { fontSize: FontSize.sm, fontWeight: FontWeight.semibold },
  byLine:      { fontSize: FontSize.xs, color: Colors.textMuted },
  summaryCard: { gap: Spacing.md },
  summaryTitle:{ fontSize: FontSize.md, fontWeight: FontWeight.semibold, color: Colors.textPrimary },
  summaryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  summaryItem: { width: '45%', backgroundColor: Colors.surfaceLight, borderRadius: Radius.lg, padding: Spacing.md, alignItems: 'center', gap: 4 },
  summaryVal:  { fontSize: FontSize.xxl, fontWeight: FontWeight.black },
  summaryLbl:  { fontSize: FontSize.xs, color: Colors.textMuted },
  tipsCard:    { gap: Spacing.md },
  tipsHeader:  { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tipsTitle:   { fontSize: FontSize.md, fontWeight: FontWeight.semibold, color: Colors.textPrimary },
  tipItem:     { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  tipDot:      { width: 6, height: 6, borderRadius: 3, backgroundColor: Colors.accent, marginTop: 5 },
  tipTxt:      { fontSize: FontSize.sm, color: Colors.textMuted, flex: 1, lineHeight: 19 },
  modalSheet:  { backgroundColor: Colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 18, paddingBottom: 44, borderWidth: 1, borderColor: Colors.border },
  modalHandle: { width: 36, height: 4, borderRadius: 2, backgroundColor: Colors.surfaceLight, alignSelf: 'center', marginBottom: Spacing.md },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  modalTitle:  { fontSize: FontSize.xl, fontWeight: FontWeight.bold, color: Colors.textPrimary },
  modalSub:    { fontSize: FontSize.sm, color: Colors.textMuted, marginBottom: Spacing.md },
  modalForm:   { gap: Spacing.md },
  modalActions:{ flexDirection: 'row', gap: 10, marginTop: 4 },
});
