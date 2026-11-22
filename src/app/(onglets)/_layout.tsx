import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MakomMark } from '@/components/MakomLogo';
import { C, EXTRANET } from '@/lib/theme';

// Barre d'onglets du bas : Recherche · VEFA · MAKOMSPACE · Menu.
// v1.3 : programme neuf en stand-by (réglé dans l'extranet) -> pas d'onglet VEFA :
// Recherche · MAKOMSPACE · Gestion locative · Menu.
const ONGLETS: Record<string, { label: string; icone: keyof typeof Ionicons.glyphMap; actif: keyof typeof Ionicons.glyphMap }> = {
  index: { label: 'Recherche', icone: 'search-outline', actif: 'search' },
  vefa: { label: 'VEFA', icone: 'business-outline', actif: 'business' },
  makomspace: { label: 'MAKOMSPACE', icone: 'easel-outline', actif: 'easel' },
  gestion: { label: 'Gestion', icone: 'key-outline', actif: 'key' },
  menu: { label: 'Menu', icone: 'menu-outline', actif: 'menu' },
};

const AVEC_VEFA = ['index', 'vefa', 'makomspace', 'menu'];
const SANS_VEFA = ['index', 'makomspace', 'gestion', 'menu'];

// Mode du programme neuf (standby | code | en_ligne), relu au retour dans l'application
function useVefaVisible() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const lire = () =>
      fetch(`${EXTRANET}/api/vefa/statuts`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => setVisible(!!d && (d.mode ? d.mode !== 'standby' : !!d.publie)))
        .catch(() => setVisible(false));
    lire();
    const sub = AppState.addEventListener('change', (e) => e === 'active' && lire());
    return () => sub.remove();
  }, []);
  return visible;
}

function Barre({ state, navigation, vefaVisible }: any) {
  const ins = useSafeAreaInsets();
  const ordre = vefaVisible ? AVEC_VEFA : SANS_VEFA;
  const routes = ordre.map((n) => state.routes.find((r: any) => r.name === n)).filter(Boolean);
  return (
    <View style={[st.barre, { paddingBottom: Math.max(ins.bottom, 8) }]}>
      {routes.map((r: any) => {
        const o = ONGLETS[r.name];
        if (!o) return null;
        const actif = state.routes[state.index]?.key === r.key;
        return (
          <Pressable
            key={r.key}
            style={st.onglet}
            onPress={() => {
              const e = navigation.emit({ type: 'tabPress', target: r.key, canPreventDefault: true });
              if (!actif && !e.defaultPrevented) navigation.navigate(r.name);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: actif }}
          >
            {r.name === 'makomspace' ? (
              <MakomMark taille={23} couleur={actif ? C.brassLight : 'rgba(255,255,255,0.72)'} id={`makom-onglet-${actif ? 'a' : 'i'}`} />
            ) : (
              <Ionicons name={actif ? o.actif : o.icone} size={24} color={actif ? C.brassLight : 'rgba(255,255,255,0.72)'} />
            )}
            <Text style={[st.label, actif && { color: C.brassLight }]} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function OngletsLayout() {
  const vefaVisible = useVefaVisible();
  return (
    <Tabs screenOptions={{ headerShown: false, animation: 'shift' }} tabBar={(p) => <Barre {...p} vefaVisible={vefaVisible} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="vefa" />
      <Tabs.Screen name="makomspace" />
      <Tabs.Screen name="gestion" />
      <Tabs.Screen name="menu" />
    </Tabs>
  );
}

const st = StyleSheet.create({
  barre: { flexDirection: 'row', backgroundColor: C.navy, borderTopWidth: 2, borderTopColor: C.brass, paddingTop: 8 },
  onglet: { flex: 1, alignItems: 'center', gap: 3 },
  label: { color: 'rgba(255,255,255,0.72)', fontSize: 10.5, fontWeight: '700' },
});
