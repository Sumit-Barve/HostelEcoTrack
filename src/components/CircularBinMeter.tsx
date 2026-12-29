import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Colors, FontSize, FontWeight } from '@/lib/theme';

interface Props { value: number; label: string; size?: number }

export function CircularBinMeter({ value, label, size = 80 }: Props) {
  const r    = (size - 14) / 2;
  const circ = 2 * Math.PI * r;
  const off  = circ - (Math.min(value, 100) / 100) * circ;
  const cx   = size / 2;
  const cy   = size / 2;
  const color = value >= 80 ? Colors.danger : value >= 50 ? Colors.accent : Colors.primary;

  return (
    <View style={[styles.wrap, { width: size + 8 }]}>
      {value >= 80 && <View style={styles.badge}><Text style={styles.badgeText}>HIGH</Text></View>}
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
          <Circle cx={cx} cy={cy} r={r} stroke="rgba(255,255,255,0.07)" strokeWidth={9} fill="none" />
          <Circle cx={cx} cy={cy} r={r} stroke={color} strokeWidth={9} fill="none"
            strokeDasharray={circ} strokeDashoffset={off} strokeLinecap="round" />
        </Svg>
        <View style={[StyleSheet.absoluteFill, styles.center]}>
          <Text style={[styles.val, { color }]}>{value}%</Text>
        </View>
      </View>
      <Text style={styles.label} numberOfLines={2}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap:      { alignItems: 'center', gap: 5 },
  center:    { alignItems: 'center', justifyContent: 'center' },
  val:       { fontSize: FontSize.xs, fontWeight: FontWeight.bold },
  label:     { fontSize: 10, color: Colors.textSecondary, textAlign: 'center', width: '100%' },
  badge:     { position: 'absolute', top: -8, zIndex: 10, backgroundColor: Colors.danger, borderRadius: 999, paddingHorizontal: 5, paddingVertical: 1 },
  badgeText: { color: '#fff', fontSize: 8, fontWeight: FontWeight.bold },
});
