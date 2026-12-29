import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

import { Colors, FontSize, FontWeight } from '@/lib/theme';

export default function SplashScreen() {
  return (
    <View style={styles.root}>
      <LinearGradient colors={['#09090b', '#0c1810', '#09090b']} style={StyleSheet.absoluteFill} />
      <View style={styles.logoWrap}>
        <View style={styles.logoIcon}>
          <Ionicons name="leaf" size={46} color={Colors.primary} />
        </View>
        <Text style={styles.logoText}>WasteSmart Dev</Text>
        <Text style={styles.tagline}>Campus Sustainability Platform</Text>
      </View>
      <ActivityIndicator color={Colors.primary} style={styles.spinner} size="large" />
      <Text style={styles.version}>v1.0.0</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background, alignItems: 'center', justifyContent: 'center' },
  logoWrap: { alignItems: 'center', gap: 14 },
  logoIcon: {
    width: 96,
    height: 96,
    borderRadius: 28,
    backgroundColor: Colors.primaryDim,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: Colors.primaryGlow,
  },
  logoText: { fontSize: 38, fontWeight: FontWeight.black, color: Colors.textPrimary, letterSpacing: -1 },
  tagline: { fontSize: FontSize.md, color: Colors.textMuted },
  spinner: { position: 'absolute', bottom: 90 },
  version: { position: 'absolute', bottom: 40, fontSize: FontSize.xs, color: Colors.textMuted },
});
