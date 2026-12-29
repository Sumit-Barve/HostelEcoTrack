import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { USE_MOCK } from '@/lib/api';
import { useState, type ReactNode } from 'react';
import { Text, View, StyleSheet, TouchableOpacity } from 'react-native';
import { Button } from './Button';
import { Card } from './Card';
import { Input } from './Input';
import { DevSheet } from './DevSheet';
import { useStore } from '@/store/useStore';
import { Colors } from '@/lib/theme';
import { toast } from '@/lib/toast';
import { batch, type Batch, type Wallet, type Bin } from '@/lib/models';

export function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <DevSheet visible onClose={onClose}>
      <View style={styles.sheet}>
        <Text style={styles.title}>{title}</Text>
        {children}
        <Button variant="ghost" onPress={onClose}>
          Close
        </Button>
      </View>
    </DevSheet>
  );
}
export function StaffForm() {
  const { serverTask, busy } = useStore();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(''),
    [email, setEmail] = useState(''),
    [password, setPassword] = useState('');
  const [label, setLabel] = useState(''),
    [workers, setWorkers] = useState('5');
  const [shift, setShift] = useState<Batch['shift']>('Morning');
  function close() {
    setOpen(false);
    setPassword('');
  }
  async function save() {
    if (!/^\d{1,2}$/.test(workers) || Number(workers) < 1 || password.trim().length < 12)
      return toast.error('Use 1–99 workers and at least 12 password characters.');
    const result = await serverTask(async (api) => {
      await api.registerLeader(name, email, password, { label, workers: Number(workers), shift });
    });
    if (!result.success) return toast.error(result.error);
    close();
    setName('');
    setEmail('');
    setLabel('');
    toast.success('Leader added to dispatch list.');
  }
  return (
    <>
      <Button variant="outline" onPress={() => setOpen(true)}>
        Register Staff Leader
      </Button>
      {open && (
        <Sheet title="New cleaning batch" onClose={close}>
          <Input label="Leader name" value={name} onChangeText={setName} />
          <Input
            label="Email"
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />
          <Input
            label="Local password (12+ characters)"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />
          <Input label="Batch name" value={label} onChangeText={setLabel} />
          <Input
            label="Workers"
            value={workers}
            onChangeText={setWorkers}
            keyboardType="number-pad"
          />
          <View style={styles.row}>
            {batch.shape.shift.options.map((s) => (
              <Button
                key={s}
                variant={s === shift ? 'primary' : 'ghost'}
                size="sm"
                onPress={() => setShift(s)}
              >
                {s}
              </Button>
            ))}
          </View>
          <Button isLoading={busy} onPress={save}>
            Register leader
          </Button>
        </Sheet>
      )}
    </>
  );
}
export function Points() {
  const [visible, setVisible] = useState(false);
  const { user, wallet, serverTask, busy } = useStore();
  const [page, setPage] = useState(1),
    [data, setData] = useState<Wallet | null>(null);
  async function load(n: number) {
    const result = await serverTask(async (api) => {
      setData(await api.wallet(n));
      setPage(n);
    });
    if (!result.success) toast.error(result.error);
  }
  const balance = USE_MOCK ? user?.ecoPoints : wallet?.balance;
  if (balance == null) return null;
  return (
    <>
      <LinearGradient
        colors={['#104837', '#10231f']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ borderRadius: 22, padding: 18, gap: 8, borderWidth: 1, borderColor: '#24624d' }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Ionicons name="wallet-outline" size={22} color={Colors.primaryLight} />
          <Text style={{ flex: 1, color: 'white', fontSize: 17, fontWeight: '600' }}>
            Eco Points
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={visible ? 'Hide balance' : 'Show balance'}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
            onPress={() => setVisible(!visible)}
          >
            <Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={22} color="white" />
          </TouchableOpacity>
        </View>
        <Text style={{ fontSize: 32, fontWeight: '700', color: 'white' }}>
          {visible ? balance.toLocaleString() : '••••'}
        </Text>
        <Text style={{ color: '#afe6cc' }}>
          {USE_MOCK ? 'Demo balance' : 'Participation credits'}
        </Text>
        {!USE_MOCK && (
          <Button disabled={busy} variant="ghost" onPress={() => load(1)}>
            View history
          </Button>
        )}
      </LinearGradient>
      {data && (
        <Sheet title={'Eco Points · ' + data.balance} onClose={() => setData(null)}>
          <Text style={styles.body}>Participation credits for verified activity</Text>
          {!data.entries.length && <Text style={styles.body}>No activity yet.</Text>}
          {data.entries.map((e) => (
            <Card key={e.reference}>
              <Text style={styles.title}>
                {e.activity} +{e.points}
              </Text>
              <Text style={styles.body}>{new Date(e.at).toLocaleString()}</Text>
            </Card>
          ))}
          {page > 1 && (
            <Button disabled={busy} onPress={() => load(page - 1)}>
              Previous
            </Button>
          )}
          {page * 25 < data.count && (
            <Button disabled={busy} onPress={() => load(page + 1)}>
              Next
            </Button>
          )}
        </Sheet>
      )}
    </>
  );
}
export function BinControls() {
  const { bins, serverTask, fetchGlobalData, busy } = useStore();
  const [open, setOpen] = useState(false),
    [location, setLocation] = useState(''),
    [level, setLevel] = useState('');
  const [selected, setSelected] = useState(''),
    [history, setHistory] = useState<string[]>([]);
  const target = bins.find((b) => b._id === selected);
  async function save(action: 'add' | 'empty' | 'simulate') {
    if (action === 'simulate' && (!/^\d{1,3}$/.test(level) || Number(level) > 100))
      return toast.error('Enter a level from 0 to 100.');
    const result = await serverTask(async (api) => {
      if (action === 'add') await api.addBin(location);
      else if (target?.revision !== undefined)
        await api.readBin(
          target._id,
          target.revision,
          action === 'empty' ? undefined : Number(level),
        );
      else throw Error('Select a bin first.');
    });
    await fetchGlobalData();
    if (!result.success) return toast.error(result.error);
    setSelected('');
    setHistory([]);
    setLocation('');
    setLevel('');
  }
  async function select(bin: Bin) {
    const result = await serverTask(async (api) => {
      const rows = await api.history(bin._id);
      setHistory(
        rows.events.map(
          (e) =>
            new Date(e.at).toLocaleString() +
            ' · ' +
            e.action +
            ' · ' +
            e.capacityLevel +
            '% ' +
            (e.alertChange ?? ''),
        ),
      );
      setSelected(bin._id);
      setLevel('');
    });
    if (!result.success) toast.error(result.error);
  }
  return (
    <>
      <Button variant="outline" onPress={() => setOpen(true)}>
        Manage simulated bins
      </Button>
      {open && (
        <Sheet
          title="Simulated bins"
          onClose={() => {
            setOpen(false);
            setSelected('');
          }}
        >
          {target ? (
            <>
              <Text style={styles.title}>
                {target.location} · {target.capacityLevel}%
              </Text>
              <Input
                label="Simulated fill level (%)"
                value={level}
                onChangeText={setLevel}
                keyboardType="number-pad"
              />
              <Button disabled={busy} onPress={() => save('simulate')}>
                Update reading
              </Button>
              <Button disabled={busy} variant="outline" onPress={() => save('empty')}>
                Mark empty
              </Button>
              <Button variant="ghost" onPress={() => setSelected('')}>
                Back to bins
              </Button>
              {history.map((line, i) => (
                <Text key={i} style={styles.body}>
                  {line}
                </Text>
              ))}
            </>
          ) : (
            <>
              <Input label="New location" value={location} onChangeText={setLocation} />
              <Button disabled={busy} onPress={() => save('add')}>
                Add simulated bin
              </Button>
              {bins.map((b) => (
                <Button key={b._id} disabled={busy} variant="outline" onPress={() => select(b)}>
                  {b.location + ' · ' + b.capacityLevel + '% · ' + b.status}
                </Button>
              ))}
            </>
          )}
        </Sheet>
      )}
    </>
  );
}
const styles = StyleSheet.create({
  sheet: {
    gap: 14,
    padding: 22,
    paddingBottom: 48,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: Colors.surface,
  },
  title: { fontSize: 17, fontWeight: '600', color: Colors.textPrimary },
  body: { color: Colors.textSecondary },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
