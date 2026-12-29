import { useEffect, useState } from 'react';
import { Text, View, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors } from '@/lib/theme';
import { slots, slotStart } from '@/lib/models';
import { USE_MOCK } from '@/lib/api';
import { Input } from './Input';
import { Button } from './Button';

function dayKey(d: Date) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}
type Props = {
  date: string;
  slot: string;
  setDate: (v: string) => void;
  setSlot: (v: string) => void;
};
export function BookingSchedule({ date, slot, setDate, setSlot }: Props) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const today = USE_MOCK
    ? dayKey(new Date(now))
    : new Date(now + 330 * 60000).toISOString().slice(0, 10);
  const [month, change] = useState(() => new Date(today.slice(0, 7) + '-01T12:00:00'));
  const [open, toggle] = useState(false);
  const offset = (n: number, day = 1) =>
    new Date(month.getFullYear(), month.getMonth() + n, day, 12);
  const available = (d: string, t: string) => slotStart(d, t, !USE_MOCK) > now;
  function choose(d: string) {
    setDate(d);
    const next = slots.find((t) => available(d, t));
    if (next && !available(d, slot)) setSlot(next);
  }
  const days = month.getDay() + offset(1, 0).getDate();
  return (
    <View style={{ gap: 10 }}>
      <Input label="Preferred date" placeholder="YYYY-MM-DD" value={date} onChangeText={choose} />
      <Button
        variant="ghost"
        onPress={() => {
          if (
            !open &&
            /^\d{4}-\d{2}-\d{2}$/.test(date) &&
            date >= today &&
            slots.some((t) => available(date, t))
          )
            change(new Date(date.slice(0, 7) + '-01T12:00:00'));
          toggle(!open);
        }}
      >
        {open ? 'Close calendar' : 'Choose from calendar'}
      </Button>
      {open && (
        <View>
          <View style={s.row}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              disabled={dayKey(month).slice(0, 7) <= today.slice(0, 7)}
              style={s.arrow}
              onPress={() => change(offset(-1))}
            >
              <Text style={s.label}>‹</Text>
            </TouchableOpacity>
            <Text style={s.label}>
              {month.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
            </Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Next month"
              style={s.arrow}
              onPress={() => change(offset(1))}
            >
              <Text style={s.label}>›</Text>
            </TouchableOpacity>
          </View>
          <View style={s.row}>
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
              <Text key={d} style={[s.cell, { textAlign: 'center', color: Colors.textSecondary }]}>
                {d}
              </Text>
            ))}
          </View>
          {Array.from({ length: Math.ceil(days / 7) }, (_, week) => (
            <View key={week} style={s.row}>
              {Array.from({ length: 7 }, (_, i) => {
                const day = week * 7 + i + 1 - month.getDay();
                if (day < 1 || day > days - month.getDay()) return <View style={s.cell} key={i} />;
                const d = dayKey(offset(0, day));
                const disabled = !slots.some((t) => available(d, t));
                return (
                  <TouchableOpacity
                    key={i}
                    accessibilityRole="button"
                    accessibilityLabel={'Choose ' + d}
                    accessibilityState={{ selected: d === date, disabled }}
                    disabled={disabled}
                    style={[
                      s.cell,
                      {
                        minHeight: 44,
                        opacity: disabled ? 0.4 : 1,
                        backgroundColor: d === date ? '#047857' : 'transparent',
                      },
                    ]}
                    onPress={() => {
                      choose(d);
                      toggle(false);
                    }}
                  >
                    <Text
                      style={{ color: d === today && d !== date ? Colors.primaryLight : 'white' }}
                    >
                      {day}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          ))}
        </View>
      )}
      <Text style={s.label}>Time slot · {USE_MOCK ? 'local time' : 'IST'}</Text>
      {slots.map((t) => {
        const disabled = /^\d{4}-\d{2}-\d{2}$/.test(date) && !available(date, t);
        const selected = t === slot && !disabled;
        return (
          <TouchableOpacity
            key={t}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected, disabled }}
            disabled={disabled}
            onPress={() => setSlot(t)}
            style={[s.option, { borderColor: selected ? Colors.primary : Colors.border }]}
          >
            <Text style={{ color: selected ? Colors.primaryLight : Colors.textSecondary }}>
              {selected ? '● ' : '○ '}
              {t}
              {disabled ? ' · Closed' : ''}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cell: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  arrow: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 16, fontWeight: '600', color: 'white', flexShrink: 1 },
  option: {
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    justifyContent: 'center',
  },
});
