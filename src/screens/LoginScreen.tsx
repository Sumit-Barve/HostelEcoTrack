import { showDialog } from '@/lib/dialog';
import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, KeyboardAvoidingView, Platform } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useStore } from '@/store/useStore';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { Colors, Spacing, FontSize, FontWeight, Radius } from '@/lib/theme';
import { USE_MOCK } from '@/lib/api';

const DEMO = [
  { role: 'Hosteller',     email: 'hosteller@demo.com',   color: Colors.primary },
  { role: 'Warden',        email: 'warden@demo.com',       color: Colors.purple  },
  { role: 'Mess Admin',    email: 'messadmin@demo.com',    color: Colors.accent  },
  { role: 'Non-Hosteller', email: 'nonhosteller@demo.com', color: Colors.rose    },
  { role: 'Staff Leader', email: 'staffleader@demo.com', color: Colors.accent },
];


export default function LoginScreen() {
  const router = useRouter();
  const { login, resetDemo } = useStore();
  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [showPw,   setShowPw]   = useState(false);
  const [error,    setError]    = useState('');
  const [loading,  setLoading]  = useState(false);

  async function handleLogin() {
    if (!email.trim() || !password) { setError('Please enter email and password'); return; }
    setLoading(true); setError('');
    const res = await login(email.trim(), password);
    setLoading(false);
    if (!res.success) {
      setError(res.error ?? 'Login failed');
    }
  }

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <LinearGradient colors={['#09090b', '#0c1810', '#09090b']} style={StyleSheet.absoluteFill} />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>

        {/* Logo */}
        <View style={styles.logoRow}>
          <View style={styles.logoBox}><Ionicons name="leaf" size={30} color={Colors.primary} /></View>
          <Text style={styles.logoText}>WasteSmart Dev</Text>
        </View>

        <Text style={styles.title}>Welcome Back</Text>
        <Text style={styles.sub}>Sign in to manage campus sustainability</Text>

        {/* Mode badge */}
        <View style={[styles.modeBadge, { borderColor: USE_MOCK ? Colors.accent : Colors.primary }]}>
          <Ionicons name={USE_MOCK ? 'flash' : 'cloud-outline'} size={12} color={USE_MOCK ? Colors.accent : Colors.primary} />
          <Text style={[styles.modeText, { color: USE_MOCK ? Colors.accent : Colors.primary }]}>
            {USE_MOCK ? 'Demo Mode (mock data)' : 'Local API · emulator only'}
          </Text>
        </View>

        {/* Demo login chips */}
        {USE_MOCK && (
          <View style={styles.demoSection}>
            <Text style={styles.demoLabel}>QUICK DEMO LOGIN</Text>
            <View style={styles.chips}>
              {DEMO.map(d => (
                <TouchableOpacity key={d.role} style={[styles.chip, { borderColor: d.color }]}
                  onPress={() => { setEmail(d.email); setPassword('demo123'); setError(''); }} activeOpacity={0.75}>
                  <View style={[styles.chipDot, { backgroundColor: d.color }]} />
                  <Text style={[styles.chipText, { color: d.color }]}>{d.role}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}

        {/* Form */}
        <View style={styles.form}>
          {!!error && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={15} color={Colors.danger} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}
          <Input label="Email Address" value={email} onChangeText={setEmail}
            placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
          <View>
            <Input label="Password" value={password} onChangeText={setPassword}
              placeholder="Your password" secureTextEntry={!showPw} />
            <TouchableOpacity style={styles.eye} onPress={() => setShowPw(v => !v)}>
              <Ionicons name={showPw ? 'eye-off' : 'eye'} size={17} color={Colors.textMuted} />
            </TouchableOpacity>
          </View>
          <Button onPress={handleLogin} isLoading={loading} size="lg" style={{ borderRadius: Radius.xl, marginTop: 4 }}>
            Sign In
          </Button>
        </View>

        <TouchableOpacity onPress={() => router.push('/register')} style={styles.switchRow}>
          <Text style={styles.switchTxt}>Don't have an account? </Text>
          <Text style={styles.switchLink}>Create one</Text>
        </TouchableOpacity>
        {USE_MOCK && <TouchableOpacity accessibilityRole="button" style={{ padding: 18 }} onPress={() =>
          showDialog('Reset demo data?', 'Removes all local Dev accounts, requests, listings and bookings. Restores sample data.', [
            {text:'Cancel',style:'cancel'},
            {text:'Reset',style:'destructive',onPress:async()=>{
              const result=await resetDemo(); setEmail(''); setPassword(''); setError('');
              showDialog(result.success?'Demo reset':result.error);
            }}
          ])}>
          <Text style={{textAlign:"center",color:Colors.textSecondary}}>Reset demo data</Text>
        </TouchableOpacity>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root:       { flex: 1, backgroundColor: Colors.background },
  scroll:     { flexGrow: 1, padding: Spacing.lg, paddingTop: 64, paddingBottom: 40 },
  logoRow:    { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: Spacing.xl },
  logoBox:    { width: 50, height: 50, borderRadius: 15, backgroundColor: Colors.primaryDim, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.primaryGlow },
  logoText:   { fontSize: FontSize.xxl, fontWeight: FontWeight.bold, color: Colors.textPrimary },
  title:      { fontSize: FontSize.title, fontWeight: FontWeight.black, color: Colors.textPrimary, marginBottom: 6 },
  sub:        { fontSize: FontSize.md, color: Colors.textMuted, marginBottom: Spacing.lg },
  modeBadge:  { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', borderWidth: 1, borderRadius: Radius.full, paddingHorizontal: 10, paddingVertical: 4, marginBottom: Spacing.lg },
  modeText:   { fontSize: FontSize.xs, fontWeight: FontWeight.semibold },
  demoSection:{ marginBottom: Spacing.xl },
  demoLabel:  { fontSize: FontSize.xs, fontWeight: FontWeight.semibold, color: Colors.textMuted, letterSpacing: 1, marginBottom: 8 },
  chips:      { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip:       { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: Radius.full, borderWidth: 1, backgroundColor: 'rgba(255,255,255,0.03)' },
  chipDot:    { width: 7, height: 7, borderRadius: 4 },
  chipText:   { fontSize: FontSize.sm, fontWeight: FontWeight.medium },
  form:       { gap: Spacing.md },
  errorBox:   { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: Colors.dangerDim, borderWidth: 1, borderColor: 'rgba(239,68,68,0.3)', borderRadius: Radius.md, padding: 12 },
  errorText:  { color: Colors.textDanger, fontSize: FontSize.sm, flex: 1 },
  eye:        { position: 'absolute', right: 14, bottom: 14 },
  switchRow:  { flexDirection: 'row', justifyContent: 'center', marginTop: Spacing.xl },
  switchTxt:  { fontSize: FontSize.md, color: Colors.textMuted },
  switchLink: { fontSize: FontSize.md, color: Colors.primary, fontWeight: FontWeight.semibold },
});
