import { Batch, batch } from '@/lib/models';
import { USE_MOCK } from '@/lib/api';
import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, KeyboardAvoidingView, Platform } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useStore, User } from '@/store/useStore';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { Colors, Spacing, FontSize, FontWeight, Radius } from '@/lib/theme';

type Role = User['role'];
const ROLES: { id: Role; label: string; icon: any; desc: string; color: string }[] = [
  { id: 'Hosteller',    label: 'Hosteller',    icon: 'bed-outline',        desc: 'Book cleaning & track bins',  color: Colors.primary },
  { id: 'Warden',       label: 'Warden',        icon: 'shield-checkmark',   desc: 'Manage campus operations',    color: Colors.purple  },
  { id: 'MessAdmin',    label: 'Mess Admin',    icon: 'restaurant-outline', desc: 'Post surplus food listings',  color: Colors.accent  },
  { id: 'NonHosteller', label: 'Non-Hosteller', icon: 'location-outline',   desc: 'Reserve food from campus',   color: Colors.rose    },
  { id: 'StaffLeader', label: 'Staff Leader', icon: 'people-outline', desc: 'Lead a cleaning batch', color: Colors.accent },
];

export default function RegisterScreen() {
  const router = useRouter();
  const { register } = useStore();
  const [name,     setName]     = useState('');
  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [role,     setRole]     = useState<Role>('Hosteller');
  const [label, setLabel] = useState('');
  const [shift, setShift] = useState<Batch['shift']>('Morning');
  const [workers, setWorkers] = useState('5');
  const [showPw,   setShowPw]   = useState(false);
  const [error,    setError]    = useState('');
  const [loading,  setLoading]  = useState(false);

  async function handleRegister() {
    if (!name.trim() || !email.trim() || !password) { setError('All fields are required'); return; }
    if (password.trim().length < (USE_MOCK?6:12)) { setError(USE_MOCK?'Use at least 6 characters':'Use at least 12 characters'); return; }
    setLoading(true); setError('');
    const res = await register(name.trim(), email.trim(), password, role,
      role === 'StaffLeader' ? {label, shift, workers: /^\d{1,2}$/.test(workers) ? Number(workers) : 0} : undefined);
    setLoading(false);
    if (!res.success) {
      setError(res.error ?? 'Registration failed');
    }
  }

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <LinearGradient colors={['#09090b', '#0c1810', '#09090b']} style={StyleSheet.absoluteFill} />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>

        <TouchableOpacity onPress={() => router.canGoBack() ? router.back() : router.replace("/login")} style={styles.back}>
          <Ionicons name="arrow-back" size={22} color={Colors.textSecondary} />
        </TouchableOpacity>

        <View style={styles.logoRow}>
          <View style={styles.logoBox}><Ionicons name="leaf" size={26} color={Colors.primary} /></View>
          <Text style={styles.logoText}>WasteSmart Dev</Text>
        </View>

        <Text style={styles.title}>Create Account</Text>
        <Text style={styles.sub}>{USE_MOCK ? "Local demo only. Use a made-up email and password." : "Register on the development server"}</Text>

        {/* Role Grid */}
        <Text style={styles.sectionLabel}>SELECT YOUR ROLE</Text>
        <View style={styles.roleGrid}>
          {ROLES.filter(r => USE_MOCK || r.id === "Hosteller" || r.id === "NonHosteller").map(r => {
            const sel = role === r.id;
            return (
              <TouchableOpacity key={r.id} activeOpacity={0.8}
                style={[styles.roleCard, sel && { borderColor: r.color, backgroundColor: `${r.color}15` }]}
                onPress={() => setRole(r.id)}>
                <View style={[styles.roleIconWrap, { backgroundColor: `${r.color}20` }]}>
                  <Ionicons name={r.icon} size={20} color={r.color} />
                </View>
                <Text style={[styles.roleLabel, sel && { color: r.color }]}>{r.label}</Text>
                <Text style={styles.roleDesc}>{r.desc}</Text>
                {sel && (
                  <View style={[styles.checkBadge, { backgroundColor: r.color }]}>
                    <Ionicons name="checkmark" size={10} color="#fff" />
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Form */}
        <View style={styles.form}>
          {!!error && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={15} color={Colors.danger} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}
          {role === 'StaffLeader' && <>
            <Input label="Batch name" placeholder="Batch Delta" value={label} onChangeText={setLabel} maxLength={36} />
            <Text style={styles.sectionLabel}>WORKING SHIFT</Text>
            <View style={{flexDirection:'row', flexWrap:'wrap', gap:10}}>
              {batch.shape.shift.options.map(item => (
                <TouchableOpacity key={item} accessibilityRole="radio" accessibilityState={{checked:shift===item}}
                  onPress={() => setShift(item)} style={{padding:10, borderRadius:16, backgroundColor:shift===item ? Colors.accentDim : Colors.surface}}>
                  <Text style={{color:shift===item ? Colors.accent : Colors.textSecondary}}>{item}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Input label="Workers in batch" keyboardType="number-pad" value={workers} onChangeText={setWorkers} maxLength={2} />
          </>}
          <Input label="Full Name" value={name} onChangeText={setName} placeholder="e.g. Arjun Shah" autoCapitalize="words" />
          <Input label="Email Address" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
          <View>
            <Input label={USE_MOCK?'Password (min 6 chars)':'Password (min 12 chars)'} value={password} onChangeText={setPassword} placeholder="Create a strong password" secureTextEntry={!showPw} />
            <TouchableOpacity style={styles.eye} onPress={() => setShowPw(v => !v)}>
              <Ionicons name={showPw ? 'eye-off' : 'eye'} size={17} color={Colors.textMuted} />
            </TouchableOpacity>
          </View>
          <Button onPress={handleRegister} isLoading={loading} size="lg" style={{ borderRadius: Radius.xl, marginTop: 4 }}>
            Create Account
          </Button>
        </View>

        <TouchableOpacity onPress={() => router.canGoBack() ? router.back() : router.replace("/login")} style={styles.switchRow}>
          <Text style={styles.switchTxt}>Already have an account? </Text>
          <Text style={styles.switchLink}>Sign in</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root:         { flex: 1, backgroundColor: Colors.background },
  scroll:       { flexGrow: 1, padding: Spacing.lg, paddingTop: 52, paddingBottom: 40 },
  back:         { marginBottom: Spacing.lg },
  logoRow:      { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: Spacing.xl },
  logoBox:      { width: 46, height: 46, borderRadius: 14, backgroundColor: Colors.primaryDim, alignItems: 'center', justifyContent: 'center' },
  logoText:     { fontSize: FontSize.xxl, fontWeight: FontWeight.bold, color: Colors.textPrimary },
  title:        { fontSize: FontSize.title, fontWeight: FontWeight.black, color: Colors.textPrimary, marginBottom: 6 },
  sub:          { fontSize: FontSize.md, color: Colors.textMuted, marginBottom: Spacing.xl },
  sectionLabel: { fontSize: FontSize.xs, fontWeight: FontWeight.semibold, color: Colors.textMuted, letterSpacing: 1, marginBottom: 10 },
  roleGrid:     { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: Spacing.xl },
  roleCard:     { width: '47.5%', backgroundColor: Colors.surface, borderRadius: Radius.xl, borderWidth: 1.5, borderColor: Colors.border, padding: Spacing.md, gap: 5, position: 'relative' },
  roleIconWrap: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  roleLabel:    { fontSize: FontSize.md, fontWeight: FontWeight.semibold, color: Colors.textPrimary },
  roleDesc:     { fontSize: FontSize.xs, color: Colors.textMuted, lineHeight: 16 },
  checkBadge:   { position: 'absolute', top: 10, right: 10, width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  form:         { gap: Spacing.md },
  errorBox:     { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: Colors.dangerDim, borderWidth: 1, borderColor: 'rgba(239,68,68,0.3)', borderRadius: Radius.md, padding: 12 },
  errorText:    { color: Colors.textDanger, fontSize: FontSize.sm, flex: 1 },
  eye:          { position: 'absolute', right: 14, bottom: 14 },
  switchRow:    { flexDirection: 'row', justifyContent: 'center', marginTop: Spacing.xl },
  switchTxt:    { fontSize: FontSize.md, color: Colors.textMuted },
  switchLink:   { fontSize: FontSize.md, color: Colors.primary, fontWeight: FontWeight.semibold },
});
