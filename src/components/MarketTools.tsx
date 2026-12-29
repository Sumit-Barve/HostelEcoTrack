import { useState } from 'react';
import { Text, View, StyleSheet } from 'react-native';
export { Redeem } from './Redeem';
import QRCode from 'react-native-qrcode-svg';
import { Button } from './Button';
import { Input } from './Input';
import { Card } from './Card';
import { Colors } from '@/lib/theme';
import { toast } from '@/lib/toast';
import { useStore } from '@/store/useStore';
import { type FoodItem, type Receipt, type Pickup } from '@/lib/models';

function timeField(value: string) {
  return new Date(Date.parse(value) + 330 * 60000).toISOString().slice(0, 16).replace('T', ' ');
}
export function initialPickup(item?: FoodItem) {
  const after = (minutes: number) => new Date(Date.now() + minutes * 60000).toISOString();
  return {
    quantity: String(item?.quantity ?? 1),
    pickupLocation: item?.pickupLocation ?? '',
    pickupStart: timeField(item?.pickupStart ?? after(0)),
    pickupEnd: timeField(item?.pickupEnd ?? after(120)),
    expiresAt: timeField(item?.expiresAt ?? after(90)),
  };
}
type Form = ReturnType<typeof initialPickup>;
export function parsePickup(form: Form): Pickup {
  function instant(v: string) {
    if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(v)) throw Error('Use YYYY-MM-DD HH:mm in IST.');
    const date = new Date(v.replace(' ', 'T') + ':00+05:30');
    if (!Number.isFinite(date.getTime()) || timeField(date.toISOString()) !== v)
      throw Error('Enter a valid date and time.');
    return date.toISOString();
  }
  const pickupStart = instant(form.pickupStart),
    pickupEnd = instant(form.pickupEnd),
    expiresAt = instant(form.expiresAt);
  if (pickupEnd <= pickupStart || expiresAt > pickupEnd || Date.parse(expiresAt) <= Date.now())
    throw Error('Bookings must close in the future, by pickup end. Check the pickup window.');
  if (!/^\d{1,4}$/.test(form.quantity) || +form.quantity < 1 || +form.quantity > 1000)
    throw Error('Use 1 to 1000 servings.');
  if (form.pickupLocation.trim().length < 2) throw Error('Enter the pickup location.');
  return {
    quantity: +form.quantity,
    pickupLocation: form.pickupLocation.trim(),
    pickupStart,
    pickupEnd,
    expiresAt,
  };
}
export function PickupFields({ form, setForm }: { form: Form; setForm: (f: Form) => void }) {
  const fields: [keyof Form, string][] = [
    ['quantity', 'Servings'],
    ['pickupLocation', 'Pickup location'],
    ['pickupStart', 'Pickup starts'],
    ['pickupEnd', 'Pickup ends'],
    ['expiresAt', 'Booking deadline'],
  ];
  return (
    <>
      <Text style={s.body}>Campus time (IST) · YYYY-MM-DD HH:mm</Text>
      {fields.map(([key, label]) => (
        <Input
          key={key}
          label={label}
          value={form[key]}
          onChangeText={(v) => setForm({ ...form, [key]: v })}
          keyboardType={key === 'quantity' ? 'number-pad' : 'default'}
        />
      ))}
    </>
  );
}
export function PickupDetails({ item }: { item: FoodItem }) {
  if (!item.pickupStart || !item.pickupEnd || !item.expiresAt) return null;
  return (
    <View style={{ gap: 6, backgroundColor: '#102b24', padding: 12, borderRadius: 14 }}>
      <Text style={s.title}>{item.pickupLocation}</Text>
      <Text style={{ color: Colors.primaryLight, fontWeight: '600' }}>
        {item.remaining} of {item.quantity} servings left
      </Text>
      <Text style={s.body}>
        Pickup (IST) · {timeField(item.pickupStart)} – {timeField(item.pickupEnd)}
      </Text>
      <Text style={s.body}>Booking deadline (IST) · {timeField(item.expiresAt)}</Text>
    </View>
  );
}
export function ReservationButton({ item, onBooked }: { item: FoodItem; onBooked: () => void }) {
  const { reserveFood, busy, receipts, fetchGlobalData } = useStore();
  const [value, setValue] = useState('1');
  if (receipts.some((b) => b.listingId === item._id))
    return <Text style={s.body}>Already in My Bookings</Text>;
  async function submit() {
    const result = await reserveFood(item, Number(value));
    if (result.success) onBooked();
    else toast.error(result.error);
    void fetchGlobalData();
  }
  return (
    <>
      <Input
        label="Servings (one reservation per listing)"
        value={value}
        onChangeText={setValue}
        keyboardType="number-pad"
        maxLength={4}
      />
      <Button
        disabled={
          busy ||
          !/^\d{1,4}$/.test(value) ||
          Number(value) < 1 ||
          Number(value) > (item.remaining ?? 0)
        }
        onPress={submit}
      >
        {'Reserve · ₹' + (item.price * (Number(value) || 0)).toFixed(2)}
      </Button>
    </>
  );
}
export function BookingCard({ receipt: b }: { receipt: Receipt }) {
  const active = b.status === 'Reserved' && Date.parse(b.pickupEnd) > Date.now();
  return (
    <Card style={{ gap: 12 }}>
      <Text style={s.title}>
        {b.title} × {b.quantity} · ₹{(b.totalPaise / 100).toFixed(2)}
      </Text>
      <Text style={s.body}>
        {!active && b.status === 'Reserved' ? 'Expired' : b.status} · {b.pickupLocation}
        {'\n'}Pickup (IST) {timeField(b.pickupStart)} – {timeField(b.pickupEnd)}
      </Text>
      {active && b.token && (
        <>
          <View style={{ backgroundColor: 'white', padding: 14, alignSelf: 'center' }}>
            <QRCode value={b.token} size={160} />
          </View>
          <Text style={s.body}>Show once at pickup. Keep this code private.</Text>
          <Text selectable style={s.body}>
            {b.token}
          </Text>
        </>
      )}
    </Card>
  );
}
const s = StyleSheet.create({
  body: { color: Colors.textSecondary, lineHeight: 21 },
  title: { color: 'white', fontWeight: '600', fontSize: 17 },
});
