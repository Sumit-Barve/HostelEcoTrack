import { type ComponentProps, useState } from 'react';
import { Text, View, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore, type Bin } from '@/store/useStore';
import { Colors } from '@/lib/theme';
import { showDialog } from '@/lib/dialog';
import { USE_MOCK } from '@/lib/api';

export function DashboardHeader({
  title,
  icon,
  color,
}: {
  title: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  color: string;
}) {
  const { user, logout } = useStore();
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.header, { paddingTop: Math.max(14, insets.top + 8) }]}>
      <View style={[s.icon, { backgroundColor: color + '1c' }]}>
        <Ionicons name={icon} size={23} color={color} />
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Text accessibilityRole="header" style={s.title}>
          {title}
        </Text>
        <View style={s.wrap}>
          <Text style={[s.mode, { color }]}>{USE_MOCK ? 'DEMO' : 'LOCAL API'}</Text>
          <Text style={s.name}>{user?.name}</Text>
        </View>
      </View>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Sign out"
        style={s.icon}
        onPress={() =>
          showDialog('Logout', 'Sign out?', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Logout', style: 'destructive', onPress: logout },
          ])
        }
      >
        <Ionicons name="log-out-outline" color={Colors.textSecondary} size={22} />
      </TouchableOpacity>
    </View>
  );
}

export function BinReadings({ bins }: { bins: Bin[] }) {
  const ordered = [...bins].sort((a, b) => b.capacityLevel - a.capacityLevel);
  const [expanded, setExpanded] = useState(false);
  const count = Math.max(3, ordered.filter((b) => b.capacityLevel >= 80).length);
  if (!ordered.length) return <Text style={s.name}>No simulated bins registered.</Text>;
  return (
    <View style={{ gap: 18 }}>
      {(expanded ? ordered : ordered.slice(0, count)).map((b) => {
        const color =
          b.capacityLevel >= 80
            ? Colors.textDanger
            : b.capacityLevel >= 50
              ? Colors.accent
              : Colors.primaryLight;
        return (
          <View
            key={b._id}
            accessible
            accessibilityLabel={b.location + ', ' + b.capacityLevel + ' percent, ' + b.status}
            style={{ gap: 7 }}
          >
            <View style={s.between}>
              <Text style={s.place}>{b.location}</Text>
              <Text style={{ color, fontWeight: '600', fontSize: 13 }}>
                {b.status} · {b.capacityLevel}%
              </Text>
            </View>
            <View style={s.track}>
              <View
                style={{
                  width: `${b.capacityLevel}%`,
                  backgroundColor: color,
                  height: 7,
                  borderRadius: 7,
                }}
              />
            </View>
            {b.observedAt && (
              <Text style={s.name}>Updated {new Date(b.observedAt).toLocaleString()}</Text>
            )}
          </View>
        );
      })}
      {ordered.length > count && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          style={s.control}
          onPress={() => setExpanded(!expanded)}
        >
          <Text style={s.link}>
            {expanded ? 'Show fewer' : 'View all ' + ordered.length + ' bins'}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

export function Filters<T extends string>({
  items,
  value,
  select,
}: {
  items: readonly T[];
  value: T;
  select: (v: T) => void;
}) {
  return (
    <View style={s.wrap}>
      {items.map((item) => (
        <TouchableOpacity
          key={item}
          accessibilityRole="button"
          accessibilityState={{ selected: value === item }}
          onPress={() => select(item)}
          style={[s.filter, value === item && s.chosen]}
        >
          <Text
            style={{
              color: value === item ? Colors.primaryLight : Colors.textSecondary,
              fontWeight: '600',
              fontSize: 13,
            }}
          >
            {item}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

export function FoodDescription({ description }: { description: string }) {
  const [expanded, setExpanded] = useState(false);
  const long = description.length > 96;
  return (
    <View>
      <Text style={[s.name, { fontSize: 14, lineHeight: 21 }]}>
        {long && !expanded ? description.slice(0, 96).trimEnd() + '…' : description}
      </Text>
      {long && (
        <TouchableOpacity
          style={s.control}
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          onPress={() => setExpanded(!expanded)}
        >
          <Text style={s.link}>{expanded ? 'Show less' : 'Read full description'}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderColor: Colors.border,
  },
  title: { fontWeight: '700', fontSize: 20, letterSpacing: -0.5, color: 'white' },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 15 },
  mode: { fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  name: { fontSize: 13, color: Colors.textSecondary, flexShrink: 1 },
  place: { fontSize: 14, color: 'white', fontWeight: '500', flexShrink: 1 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7 },
  between: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 },
  track: { borderRadius: 8, height: 7, backgroundColor: '#34383a' },
  control: { minHeight: 44, justifyContent: 'center' },
  link: { color: Colors.primaryLight, fontWeight: '600' },
  filter: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    minHeight: 44,
    justifyContent: 'center',
  },
  chosen: { borderColor: Colors.primary, backgroundColor: Colors.primaryDim },
});
