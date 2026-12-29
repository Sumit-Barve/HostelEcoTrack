import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { Colors, FontSize, FontWeight, Radius } from '@/lib/theme';

type S = string;
interface Props { status: S; style?: ViewStyle }

const cfg: Record<string, { bg: string; text: string; border: string }> = {
  'Review Needed': { bg: Colors.accentDim, text: Colors.accent, border: Colors.accentDim },
  'Feedback Provided': { bg: Colors.primaryDim, text: Colors.primary, border: Colors.primaryDim },
  Pending:   { bg: 'rgba(251,191,36,0.12)', text: '#fbbf24', border: 'rgba(251,191,36,0.3)'  },
  Allotted:  { bg: 'rgba(16,185,129,0.12)', text: '#10b981', border: 'rgba(16,185,129,0.3)'  },
  Assigned:  { bg: 'rgba(16,185,129,0.12)', text: '#10b981', border: 'rgba(16,185,129,0.3)'  },
  Completed: { bg: 'rgba(16,185,129,0.12)', text: '#10b981', border: 'rgba(16,185,129,0.3)'  },
  Rejected:  { bg: 'rgba(239,68,68,0.12)',  text: '#f87171', border: 'rgba(239,68,68,0.3)'   },
  Available: { bg: 'rgba(16,185,129,0.12)', text: '#10b981', border: 'rgba(16,185,129,0.3)'  },
  SoldOut:   { bg: 'rgba(251,191,36,0.12)', text: '#fbbf24', border: 'rgba(251,191,36,0.3)'  },
  Reserved:  { bg: 'rgba(251,113,133,0.12)', text: '#fb7185', border: 'rgba(251,113,133,0.3)' },
  Critical:  { bg: 'rgba(239,68,68,0.12)',  text: '#f87171', border: 'rgba(239,68,68,0.3)'   },
  Warning:   { bg: 'rgba(251,191,36,0.12)', text: '#fbbf24', border: 'rgba(251,191,36,0.3)'  },
  Normal:    { bg: 'rgba(16,185,129,0.12)', text: '#10b981', border: 'rgba(16,185,129,0.3)'  },
};

export function StatusBadge({ status, style }: Props) {
  const c = cfg[status] ?? cfg.Normal;
  return (
    <View style={[styles.badge, { backgroundColor: c.bg, borderColor: c.border }, style]}>
      <View style={[styles.dot, { backgroundColor: c.text }]} />
      <Text style={[styles.text, { color: c.text }]}>{status}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 3, borderRadius: Radius.full, borderWidth: 1, alignSelf: 'flex-start' },
  dot:   { width: 5, height: 5, borderRadius: 3 },
  text:  { fontSize: FontSize.xs, fontWeight: FontWeight.semibold },
});
