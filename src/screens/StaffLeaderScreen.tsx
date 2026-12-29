import { DashboardHeader, Filters } from '@/components/Dashboard';
import {useState,useEffect} from 'react';
import {RefreshControl} from 'react-native';
import {USE_MOCK} from '@/lib/api';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useStore } from '@/store/useStore';
import { Colors } from '@/lib/theme';
import { showDialog } from '@/lib/dialog';
import { toast } from '@/lib/toast';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { StatusBadge } from '@/components/StatusBadge';

export default function StaffLeaderScreen() {
  const { user, cleanings, busy, fetchGlobalData,loading, submitCleaning } = useStore();
  useEffect(()=>{void fetchGlobalData()},[fetchGlobalData]);
  const active = cleanings.filter((c) => c.status === 'Allotted');
  const [range,setRange]=useState<'Submitted Today'|'History'>('Submitted Today');
  const today = new Date().toDateString();
  const done = cleanings.filter(
    (c) => c.submittedAt && (range==='History'||new Date(c.submittedAt).toDateString() === today),
  );

  function confirm(id: string) {
    showDialog('Complete Task', 'Have you finished cleaning this room?', [
      { text: 'Not Yet', style: 'cancel' },
      {
        text: 'Yes, Done',
        onPress: async () => {
          const result = await submitCleaning(id);
          if (!result.success) return toast.error(result.error);
          toast.success('Submitted for hosteller review.');
        },
      },
    ]);
  }
  return (
    <LinearGradient colors={['#09090b', '#211506', '#09090b']} style={{ flex: 1 }}>
      <DashboardHeader title={`${user?.batch?.label} (${user?.batch?.shift})`} icon="people" color="#fbbf24" />

      <ScrollView refreshControl={<RefreshControl refreshing={loading} onRefresh={fetchGlobalData}/>} contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: 60 }}>
        <Text style={styles.title}>
          Active Assignments <Text style={{ color: Colors.accent }}>{active.length}</Text>
        </Text>
        {!active.length && <Text style={styles.meta}>{USE_MOCK?'No rooms assigned to this batch.':'No assignments. Pull down to refresh.'}</Text>}
        {active.map((c) => (
          <Card key={c._id} style={{ gap: 16 }}>
            <View style={styles.row}>
              <View>
                <Text style={styles.meta}>ROOM</Text>
                <Text style={[styles.title, { fontSize: 26 }]}>{c.roomNumber}</Text>
              </View>
              <StatusBadge status="Assigned" />
            </View>
            <Text style={styles.meta}>
              {c.slot} {c.date}{!USE_MOCK ? " · IST" : ""}
            </Text>
            {!USE_MOCK && <Text style={styles.meta}>Submit after the scheduled start, once cleaning is complete.</Text>}
            <Button disabled={busy} onPress={() => confirm(c._id)}>
              <Text style={styles.action}>Submit for Review</Text>
            </Button>
          </Card>
        ))}
        <Filters items={['Submitted Today','History'] as const} value={range} select={setRange}/>
        {!done.length && <Text style={styles.meta}>No submissions in this view.</Text>}
        {done.map((c) => (
          <Card key={c._id} style={styles.row}>
            <View><Text style={styles.title}>Room {c.roomNumber}</Text><Text style={styles.meta}>{c.date}</Text></View>
            <StatusBadge status={c.status} />
          </Card>
        ))}
      </ScrollView>
    </LinearGradient>
  );
}
const styles = StyleSheet.create({
  title: { color: Colors.textPrimary, fontSize: 17, fontWeight: '600', flexShrink: 1 },
  action: { color: 'white', fontWeight: '600', fontSize: 16 },
  meta: { color: Colors.textSecondary, fontSize: 14 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    flexWrap: 'wrap',
  },
});
