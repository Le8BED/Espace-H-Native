import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Alert, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bouton, Carte, Chargement, Ecran, Ligne, Message, Vide, s as ui } from '@/components/ui';
import { extranetGet, extranetPost, ouvrirDocument } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useFlip } from '@/lib/flip';
import { dateFr, initiales } from '@/lib/format';
import { AGENCE, C, ombre } from '@/lib/theme';

// Pièces communes de l'espace client : barre d'onglets (4 + Menu), en-tête,
// pastille de retour au site, documents, paiement, syndic, mes informations.

export type Onglet = { key: string; label: string; icone: keyof typeof Ionicons.glyphMap; badge?: number };

// Chargement d'une ressource de l'extranet avec rechargement (tirer vers le bas)
export function useDonnees<T>(chemin: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [erreur, setErreur] = useState('');
  const [chargement, setChargement] = useState(!!chemin);
  const charger = useCallback(async () => {
    if (!chemin) return;
    setChargement(true);
    setErreur('');
    try {
      setData(await extranetGet<T>(chemin));
    } catch (e) {
      setErreur((e as Error).message);
    } finally {
      setChargement(false);
    }
  }, [chemin]);
  useEffect(() => {
    charger();
  }, [charger]);
  return { data, erreur, chargement, charger, setData };
}

export async function ouvrir(chemin: string, nom: string) {
  try {
    await ouvrirDocument(chemin, nom);
  } catch (e) {
    Alert.alert('Document', (e as Error).message || 'Ouverture impossible');
  }
}

export function EnteteEspace({ titre, sous }: { titre: string; sous?: string }) {
  const { user } = useAuth();
  const [comptes, setComptes] = useState(false);
  const [affiche, setAffiche] = useState('');
  useEffect(() => {
    extranetGet<{ espaces: Espace[] }>('/api/auth/espaces')
      .then((d) => setAffiche(((d.espaces || []).find((e) => e.actif) || ({} as Espace)).affiche || ''))
      .catch(() => {});
  }, [user?.id]);
  const nom = affiche || user?.name || '';
  const societe = affiche && affiche !== user?.name;
  return (
    <View style={st.entete}>
      <View style={{ flex: 1 }}>
        <Text style={st.bonjour}>Bonjour {societe ? nom : nom.split(' ')[0]}</Text>
        <Text style={st.enteteTitre}>{titre}</Text>
        {sous ? <Text style={ui.petit}>{sous}</Text> : null}
      </View>
      {/* v255 : touchez l'avatar pour passer à un autre compte (nom propre, SCI…) */}
      <Pressable onPress={() => setComptes(true)} hitSlop={8} style={{ alignItems: 'center' }}>
        <View style={st.avatar}>
          <Text style={st.avatarTxt}>{initiales(user?.name)}</Text>
        </View>
        <Text style={{ fontSize: 10, color: C.navy2, marginTop: 3, fontWeight: '700' }}>Mon compte ▾</Text>
      </Pressable>
      <ChoixComptes visible={comptes} onFermer={() => setComptes(false)} />
    </View>
  );
}

// ---------- v255 : mes comptes (nom propre, SCI, domiciliation…) ----------
type Espace = { id: string; nom: string; affiche?: string; role: string; actif: boolean };
const ROLES_COMPTE: Record<string, [string, keyof typeof Ionicons.glyphMap]> = {
  proprietaire: ['Propriétaire', 'home-outline'],
  locataire: ['Locataire', 'key-outline'],
  domiciliation: ['Domiciliation', 'business-outline'],
  salle: ['MAKOMSPACE', 'calendar-outline'],
};

// v259 : boîte à idées (« il vous manque quelque chose ? ») -> envoyée à l'agence
export function BoiteIdees({ source = 'application', replie = false }: { source?: string; replie?: boolean }) {
  const [ouvert, setOuvert] = useState(!replie);
  const [texte, setTexte] = useState('');
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState(false);
  const [err, setErr] = useState('');
  if (!ouvert)
    return (
      <Pressable onPress={() => setOuvert(true)} style={[st.idees, { flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
        <Text style={{ fontSize: 20 }}>💡</Text>
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '700', color: C.navy, fontSize: 15 }}>Une idée ? Il vous manque quelque chose ?</Text>
          <Text style={ui.petit}>Dites-le-nous : nous améliorons l’application avec vous.</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={C.navy2} />
      </Pressable>
    );
  if (ok)
    return (
      <View style={st.idees}>
        <Text style={{ color: C.ok, fontWeight: '700' }}>✓ Merci ! Votre idée est transmise à l’agence.</Text>
        <Pressable onPress={() => setOk(false)} hitSlop={8}>
          <Text style={{ color: C.navy2, marginTop: 6, fontWeight: '700' }}>Envoyer une autre idée</Text>
        </Pressable>
      </View>
    );
  return (
    <View style={st.idees}>
      <Text style={{ fontWeight: '700', color: C.navy, fontSize: 15 }}>💡 Une idée ? Il vous manque quelque chose ?</Text>
      <Text style={[ui.petit, { marginVertical: 6 }]}>Dites-nous ce que vous aimeriez trouver dans l’application : nous lisons chaque message.</Text>
      <TextInput
        value={texte}
        onChangeText={setTexte}
        placeholder="Ex. : voir mes relevés par année, être prévenu quand un loyer est payé…"
        placeholderTextColor="#9aa3ae"
        multiline
        style={[st.champCompte, { minHeight: 80, textAlignVertical: 'top' }]}
      />
      {err ? <Message type="erreur" texte={err} /> : null}
      <Bouton
        titre={busy ? 'Envoi…' : 'Envoyer à l’agence'}
        variante="marine"
        desactive={busy || texte.trim().length < 3}
        onPress={async () => {
          setBusy(true);
          setErr('');
          try {
            await extranetPost('/api/suggestions', { message: texte, source });
            setTexte('');
            setOk(true);
          } catch (e) {
            setErr((e as Error).message || 'Envoi impossible.');
          } finally {
            setBusy(false);
          }
        }}
      />
    </View>
  );
}

function ChoixComptes({ visible, onFermer }: { visible: boolean; onFermer: () => void }) {
  const ins = useSafeAreaInsets();
  const { user, changerCompte, deconnecter } = useAuth();
  const { basculer } = useFlip();
  const [idees, setIdees] = useState(false);
  const [espaces, setEspaces] = useState<Espace[] | null>(null);
  const [ajout, setAjout] = useState(false);
  const [identifiant, setIdentifiant] = useState('');
  const [mdp, setMdp] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  useEffect(() => {
    if (!visible) return;
    setErr('');
    setInfo('');
    setAjout(false);
    setIdees(false);
    extranetGet<{ espaces: Espace[] }>('/api/auth/espaces')
      .then((d) => setEspaces(d.espaces || []))
      .catch(() => setEspaces([]));
  }, [visible]);
  const appliquer = async (corps: Record<string, unknown>) => {
    setBusy(true);
    setErr('');
    try {
      const d = await extranetPost<{ token?: string; user: any; profile: any; enAttente?: boolean; message?: string }>('/api/auth/espaces', corps);
      if (d.enAttente) {
        // v258 : l'agence valide l'ajout du compte
        setInfo(d.message || 'Demande envoyée à l’agence.');
        setAjout(false);
        setIdentifiant('');
        setMdp('');
        return;
      }
      onFermer();
      await changerCompte(d);
    } catch (e) {
      setErr((e as Error).message || 'Impossible pour le moment.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onFermer}>
      <Pressable style={st.voile} onPress={onFermer}>
        <Pressable style={[st.panneau, { paddingBottom: ins.bottom + 20, maxHeight: '88%' }]} onPress={() => {}}>
          <View style={st.poignee} />
          <ScrollView keyboardShouldPersistTaps="handled">
          <Text style={[ui.lib, { marginBottom: 8 }]}>Mes comptes</Text>
          {!espaces ? <Chargement /> : null}
          {(espaces || []).map((e) => {
            const [role, icone] = ROLES_COMPTE[e.role] || [e.role, 'person-outline'];
            return (
              <Pressable key={e.id} disabled={busy || e.actif} onPress={() => appliquer({ vers: e.id })} style={[st.compte, e.actif && { backgroundColor: '#f3efe7' }]}>
                <Ionicons name={icone} size={22} color={C.navy} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '700', color: C.ink, fontSize: 15 }} numberOfLines={1}>
                    {e.affiche || e.nom}
                  </Text>
                  <Text style={ui.petit}>{role}</Text>
                </View>
                {e.actif ? <Ionicons name="checkmark-circle" size={22} color={C.ok} /> : <Ionicons name="chevron-forward" size={20} color={C.navy2} />}
              </Pressable>
            );
          })}
          {!ajout ? (
            <Pressable onPress={() => setAjout(true)} style={st.compte}>
              <Ionicons name="add-circle-outline" size={22} color={C.navy} />
              <Text style={{ fontWeight: '700', color: C.navy, fontSize: 15 }}>Ajouter un compte</Text>
            </Pressable>
          ) : (
            <View style={{ marginTop: 10 }}>
              <Text style={[ui.petit, { marginBottom: 8 }]}>Votre autre compte (ex. votre SCI) : identifiant et mot de passe. Il s’ajoute à cette liste, sans reconnexion ensuite.</Text>
              <TextInput value={identifiant} onChangeText={setIdentifiant} placeholder="Identifiant" autoCapitalize="characters" autoCorrect={false} style={st.champCompte} placeholderTextColor="#9aa3ae" />
              <TextInput value={mdp} onChangeText={setMdp} placeholder="Mot de passe" secureTextEntry style={st.champCompte} placeholderTextColor="#9aa3ae" />
              <Bouton titre={busy ? 'Connexion…' : 'Ajouter et ouvrir'} variante="marine" desactive={busy || !identifiant || !mdp} onPress={() => appliquer({ action: 'ajouter', identifiant, password: mdp })} />
            </View>
          )}
          {info ? <Message type="ok" texte={`✓ ${info}`} /> : null}
          {err ? <Message type="erreur" texte={err} /> : null}

          {/* v259 : raccourcis utiles */}
          <Text style={[ui.lib, { marginTop: 16, marginBottom: 4 }]}>L’agence</Text>
          <Pressable onPress={() => Linking.openURL(`tel:${AGENCE.tel}`)} style={st.compte}>
            <Ionicons name="call-outline" size={22} color={C.navy} />
            <Text style={st.action}>Appeler l’agence</Text>
          </Pressable>
          <Pressable onPress={() => Linking.openURL(`mailto:${user?.role === 'domiciliation' ? AGENCE.email : AGENCE.emailGestion}`)} style={st.compte}>
            <Ionicons name="mail-outline" size={22} color={C.navy} />
            <Text style={st.action}>Écrire à l’agence</Text>
          </Pressable>
          <Pressable onPress={() => setIdees((v) => !v)} style={st.compte}>
            <Ionicons name="bulb-outline" size={22} color={C.navy} />
            <Text style={st.action}>Proposer une idée pour l’application</Text>
          </Pressable>
          {idees ? <BoiteIdees source="menu du compte" /> : null}
          <Pressable
            onPress={() => {
              onFermer();
              basculer(() => router.replace('/' as any));
            }}
            style={st.compte}
          >
            <Ionicons name="globe-outline" size={22} color={C.navy} />
            <Text style={st.action}>Aller sur le site de l’agence</Text>
          </Pressable>
          <Pressable
            onPress={() =>
              Alert.alert('Se déconnecter', 'Voulez-vous vous déconnecter de votre espace client ?', [
                { text: 'Annuler', style: 'cancel' },
                {
                  text: 'Se déconnecter',
                  style: 'destructive',
                  onPress: () => {
                    onFermer();
                    basculer(async () => {
                      await deconnecter();
                      router.replace('/menu' as any);
                    });
                  },
                },
              ])
            }
            style={[st.compte, { borderBottomWidth: 0 }]}
          >
            <Ionicons name="log-out-outline" size={22} color={C.danger || '#b03a2e'} />
            <Text style={[st.action, { color: C.danger || '#b03a2e' }]}>Se déconnecter</Text>
          </Pressable>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const PASTILLE: Record<string, [string, string]> = {
  proprietaire: ['Passer en mode acquéreur', '/?mode=achat'],
  locataire: ['Passer en mode locataire', '/?mode=location'],
};

export function BarreEspace({ onglets, actif, onChoisir, menu }: { onglets: Onglet[]; actif: string; onChoisir: (k: string) => void; menu: Onglet[] }) {
  const ins = useSafeAreaInsets();
  const { user, deconnecter } = useAuth();
  const { basculer } = useFlip();
  const [ouvert, setOuvert] = useState(false);
  const [texte, cible] = PASTILLE[String(user?.role)] || ['Passer au site de l’agence', '/'];
  const actifMenu = menu.some((m) => m.key === actif);

  const choisir = (k: string) => {
    setOuvert(false);
    onChoisir(k);
  };
  const sortir = () => basculer(() => router.replace(cible as any));
  const seDeconnecter = () =>
    Alert.alert('Se déconnecter', 'Voulez-vous vous déconnecter de votre espace client ?', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Se déconnecter',
        style: 'destructive',
        onPress: () => {
          setOuvert(false);
          basculer(async () => {
            await deconnecter();
            router.replace('/menu');
          });
        },
      },
    ]);

  return (
    <>
      <Pressable onPress={sortir} style={[st.pastille, { bottom: 76 + Math.max(ins.bottom, 8) }]}>
        <Text style={{ color: C.brassLight, fontSize: 17 }}>⇄</Text>
        <Text style={st.pastilleTxt}>{texte}</Text>
      </Pressable>

      <View style={[st.barre, { paddingBottom: Math.max(ins.bottom, 8) }]}>
        {onglets.slice(0, 4).map((o) => {
          const a = actif === o.key && !ouvert;
          return (
            <Pressable key={o.key} style={st.onglet} onPress={() => choisir(o.key)}>
              <View>
                <Ionicons name={o.icone} size={23} color={a ? C.brassLight : 'rgba(255,255,255,0.72)'} />
                {o.badge ? <Text style={st.pastilleRouge}>{o.badge}</Text> : null}
              </View>
              <Text style={[st.ongletTxt, a && { color: C.brassLight }]} numberOfLines={1}>
                {o.label}
              </Text>
            </Pressable>
          );
        })}
        <Pressable style={st.onglet} onPress={() => setOuvert(true)}>
          <Ionicons name="menu" size={24} color={ouvert || actifMenu ? C.brassLight : 'rgba(255,255,255,0.72)'} />
          <Text style={[st.ongletTxt, (ouvert || actifMenu) && { color: C.brassLight }]}>Menu</Text>
        </Pressable>
      </View>

      <Modal visible={ouvert} transparent animationType="slide" onRequestClose={() => setOuvert(false)}>
        <Pressable style={st.voile} onPress={() => setOuvert(false)}>
          <Pressable style={[st.panneau, { paddingBottom: ins.bottom + 20 }]} onPress={() => {}}>
            <View style={st.poignee} />
            <View style={st.grille}>
              {menu.map((m) => (
                <Pressable key={m.key} style={[st.tuile, actif === m.key && st.tuileActive]} onPress={() => choisir(m.key)}>
                  <Ionicons name={m.icone} size={26} color={C.navy} />
                  <Text style={st.tuileTxt}>{m.label}</Text>
                  {m.badge ? <Text style={[st.pastilleRouge, { top: 8, right: 10 }]}>{m.badge}</Text> : null}
                </Pressable>
              ))}
              <Pressable style={st.tuile} onPress={() => Linking.openURL(`tel:${AGENCE.tel}`)}>
                <Ionicons name="call-outline" size={26} color={C.navy} />
                <Text style={st.tuileTxt}>Appeler l’agence</Text>
              </Pressable>
            </View>
            {/* v259 : encadré « une idée ? il vous manque quelque chose ? » */}
            <BoiteIdees source="menu" replie />
            <Pressable onPress={seDeconnecter} style={st.deco}>
              <Text style={st.decoTxt}>Se déconnecter</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

// ---------- Documents ----------
type Doc = { id: number; direction: string; label: string; category: string; filename: string; mimeType: string; status: string; createdAt: string };
export function Documents() {
  const { data, erreur, chargement, charger } = useDonnees<{ documents: Doc[] }>('/api/documents');
  const docs = data?.documents || [];
  return (
    <Ecran onRefresh={charger} refreshing={chargement && !!data} basExtra={150}>
      <EnteteEspace titre="Mes documents" sous="Documents transmis par l’agence et par vous" />
      {erreur ? <Message type="erreur" texte={erreur} action="Réessayer" onAction={charger} /> : null}
      {chargement && !data ? <Chargement /> : null}
      {data && !docs.length ? <Vide texte="Aucun document pour le moment." /> : null}
      {docs.map((d) => (
        <Carte key={d.id} onPress={() => ouvrir(`/api/documents/download?id=${d.id}`, d.filename || `${d.label}.pdf`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
          <View style={st.docIcone}>
            <Ionicons name={/pdf/.test(d.mimeType) ? 'document-text' : /image/.test(d.mimeType) ? 'image' : 'document'} size={22} color={C.brass} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '700', color: C.ink, fontSize: 15 }} numberOfLines={2}>
              {d.label || d.filename}
            </Text>
            <Text style={ui.petit}>
              {d.category ? `${d.category} · ` : ''}
              {dateFr(d.createdAt)} · {d.direction === 'client_agence' ? 'envoyé par vous' : 'de l’agence'}
            </Text>
          </View>
          <Ionicons name="download-outline" size={22} color={C.inkSoft} />
        </Carte>
      ))}
    </Ecran>
  );
}

// ---------- Paiement (RIB du compte de gestion) ----------
export function Paiement({ libelle }: { libelle?: string }) {
  const { data, erreur, chargement, charger } = useDonnees<{ rib: { titulaire: string; iban: string; bic: string } | null; pdf: boolean }>('/api/rib-gestion');
  return (
    <Ecran onRefresh={charger} basExtra={150}>
      <EnteteEspace titre="Paiement" sous="Coordonnées bancaires du compte de gestion de l’agence" />
      {erreur ? <Message type="erreur" texte={erreur} /> : null}
      {chargement && !data ? <Chargement /> : null}
      {data?.rib ? (
        <Carte>
          <Ligne libelle="Titulaire" valeur={data.rib.titulaire} />
          <Ligne libelle="IBAN" valeur={data.rib.iban.replace(/(.{4})/g, '$1 ').trim()} />
          <Ligne libelle="BIC" valeur={data.rib.bic} />
          {libelle ? <Ligne libelle="Libellé du virement" valeur={libelle} /> : null}
          {data.pdf ? <Bouton titre="Télécharger le RIB (PDF)" variante="marine" onPress={() => ouvrir('/api/rib-gestion?pdf=1', 'RIB-gestion-Agence-H.pdf')} style={{ marginTop: 14 }} /> : null}
        </Carte>
      ) : null}
      <Message texte="Effectuez vos règlements uniquement sur ce compte. En cas de doute, appelez l’agence avant tout virement." />
    </Ecran>
  );
}

// ---------- Syndic ----------
export type Syndic = { nom?: string; gestionnaire?: string; telephone?: string; urgence?: string; email?: string; adresse?: string; site?: string; reference?: string; notes?: string } | null;
export function CarteSyndic({ syndic, adresse }: { syndic: Syndic; adresse?: string }) {
  return (
    <Carte>
      {adresse ? <Text style={{ fontWeight: '800', color: C.ink, marginBottom: 6 }}>{adresse}</Text> : null}
      {!syndic || !syndic.nom ? (
        <Text style={ui.petit}>Les coordonnées du syndic ne sont pas encore renseignées. L’agence reste votre interlocuteur.</Text>
      ) : (
        <>
          <Ligne libelle="Syndic" valeur={syndic.nom} />
          {syndic.gestionnaire ? <Ligne libelle="Gestionnaire" valeur={syndic.gestionnaire} /> : null}
          {syndic.reference ? <Ligne libelle="Référence" valeur={syndic.reference} /> : null}
          {syndic.adresse ? <Ligne libelle="Adresse" valeur={syndic.adresse} /> : null}
          {syndic.notes ? <Text style={[ui.petit, { marginTop: 8 }]}>{syndic.notes}</Text> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
            {syndic.telephone ? <Bouton titre="Appeler" variante="marine" onPress={() => Linking.openURL(`tel:${syndic.telephone!.replace(/\s/g, '')}`)} style={{ flexGrow: 1 }} /> : null}
            {syndic.urgence ? <Bouton titre="Urgence" variante="danger" onPress={() => Linking.openURL(`tel:${syndic.urgence!.replace(/\s/g, '')}`)} style={{ flexGrow: 1 }} /> : null}
            {syndic.email ? <Bouton titre="Écrire" variante="contour" onPress={() => Linking.openURL(`mailto:${syndic.email}`)} style={{ flexGrow: 1 }} /> : null}
          </View>
        </>
      )}
    </Carte>
  );
}

// ---------- Mes informations (complétées une seule fois) ----------
type Champ = { k: string; label: string; options: string[] | null; valeur: string; rempli: boolean; source: { par: string; le: string } | null };
export function MesInformations() {
  const { data, erreur, chargement, charger, setData } = useDonnees<{ name: string; email: string; champs: Champ[] }>('/api/mes-infos');
  const [form, setForm] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState('');
  const [err, setErr] = useState('');
  const vides = (data?.champs || []).filter((c) => !c.rempli);
  const saisis = Object.entries(form).filter(([, v]) => v.trim());

  const enregistrer = () =>
    Alert.alert('Enregistrer', 'Une fois enregistrées, ces informations ne pourront plus être modifiées que par l’agence.', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Enregistrer',
        onPress: async () => {
          setBusy(true);
          setErr('');
          try {
            const r = await extranetPost('/api/mes-infos', Object.fromEntries(saisis));
            setData(r);
            setForm({});
            setOk('Merci, vos informations sont enregistrées. L’agence en est informée.');
          } catch (e) {
            setErr((e as Error).message);
          } finally {
            setBusy(false);
          }
        },
      },
    ]);

  return (
    <Ecran onRefresh={charger} basExtra={150}>
      <EnteteEspace titre="Mes informations" />
      {erreur ? <Message type="erreur" texte={erreur} /> : null}
      {chargement && !data ? <Chargement /> : null}
      {ok ? <Message type="ok" texte={ok} /> : null}
      {err ? <Message type="erreur" texte={err} /> : null}
      {data ? (
        <Carte>
          <Ligne libelle="Nom" valeur={data.name} />
          <Ligne libelle="Email" valeur={data.email} />
          {data.champs.map((c) =>
            c.rempli ? (
              <View key={c.k} style={{ borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line, paddingVertical: 9 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
                  <Text style={ui.ligneLib}>🔒 {c.label}</Text>
                  <Text style={[ui.ligneVal]}>{c.valeur}</Text>
                </View>
                {c.source ? <Text style={[ui.petit, { textAlign: 'right' }]}>{c.source.par === 'client' ? 'renseigné par vous' : 'renseigné par l’agence'} le {dateFr(c.source.le)}</Text> : null}
              </View>
            ) : (
              <View key={c.k} style={{ paddingVertical: 8 }}>
                <Text style={[ui.ligneLib, { marginBottom: 6 }]}>{c.label}</Text>
                {c.options ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {c.options.map((o) => (
                      <Pressable key={o} onPress={() => setForm((f) => ({ ...f, [c.k]: o }))} style={[st.puce, form[c.k] === o && st.puceActive]}>
                        <Text style={[{ fontWeight: '700', color: C.ink }, form[c.k] === o && { color: '#fff' }]}>{o}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : (
                  <TextInput value={form[c.k] || ''} onChangeText={(t) => setForm((f) => ({ ...f, [c.k]: t }))} placeholder="à compléter" placeholderTextColor="#9aa3ae" keyboardType={/telephone/.test(c.k) ? 'phone-pad' : 'default'} style={st.champ} />
                )}
              </View>
            )
          )}
          {vides.length ? <Bouton titre={busy ? 'Enregistrement…' : 'Enregistrer mes informations'} onPress={enregistrer} desactive={busy || !saisis.length} style={{ marginTop: 14 }} /> : null}
        </Carte>
      ) : null}
      <Text style={ui.petit}>🔒 Pour modifier une information déjà renseignée, contactez l’agence ({AGENCE.telephone}).</Text>
    </Ecran>
  );
}

export function Encadre({ children, couleur = C.navy }: { children: ReactNode; couleur?: string }) {
  return <View style={[st.encadre, { borderLeftColor: couleur }]}>{children}</View>;
}

const st = StyleSheet.create({
  action: { fontWeight: '700', color: C.navy, fontSize: 15, flex: 1 },
  idees: { borderWidth: 1.5, borderColor: C.brass, borderRadius: 16, padding: 14, marginTop: 12, backgroundColor: '#fffaf0' },
  compte: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 10, borderRadius: 12, borderBottomWidth: 1, borderBottomColor: C.line },
  champCompte: { borderWidth: 1, borderColor: C.lineStrong, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: C.ink, backgroundColor: '#fff', marginBottom: 8 },
  entete: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16, marginTop: 4 },
  bonjour: { color: C.brass, fontWeight: '800', fontSize: 13, letterSpacing: 0.5, textTransform: 'uppercase' },
  enteteTitre: { fontSize: 28, fontWeight: '800', color: C.ink, fontFamily: 'serif' },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: C.navy, borderWidth: 2, borderColor: C.brass, alignItems: 'center', justifyContent: 'center' },
  avatarTxt: { color: C.brassLight, fontWeight: '800', fontSize: 16 },
  pastille: { position: 'absolute', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.navy, borderRadius: 999, paddingHorizontal: 18, paddingVertical: 11, borderWidth: 2, borderColor: 'rgba(200,150,44,0.7)', ...ombre },
  pastilleTxt: { color: '#fff', fontWeight: '800', fontSize: 14 },
  barre: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', backgroundColor: C.navy, borderTopWidth: 2, borderTopColor: C.brass, paddingTop: 8 },
  onglet: { flex: 1, alignItems: 'center', gap: 3 },
  ongletTxt: { color: 'rgba(255,255,255,0.72)', fontSize: 10.5, fontWeight: '700', paddingHorizontal: 2 },
  pastilleRouge: { position: 'absolute', top: -5, right: -12, minWidth: 17, height: 17, borderRadius: 9, backgroundColor: C.danger, color: '#fff', fontSize: 10.5, fontWeight: '800', textAlign: 'center', lineHeight: 17, paddingHorizontal: 3, overflow: 'hidden' },
  voile: { flex: 1, backgroundColor: 'rgba(5,15,30,0.45)', justifyContent: 'flex-end' },
  panneau: { backgroundColor: '#fff', borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 16 },
  poignee: { width: 44, height: 5, borderRadius: 3, backgroundColor: C.lineStrong, alignSelf: 'center', marginBottom: 14 },
  grille: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tuile: { width: '31%', flexGrow: 1, alignItems: 'center', gap: 6, paddingVertical: 16, paddingHorizontal: 6, borderRadius: 18, borderWidth: 1, borderColor: C.line, backgroundColor: '#f7f8fa' },
  tuileActive: { borderColor: C.brass, backgroundColor: '#fbf6ea' },
  tuileTxt: { fontSize: 12.5, fontWeight: '700', color: C.ink, textAlign: 'center' },
  deco: { marginTop: 16, borderRadius: 14, borderWidth: 1, borderColor: '#e3b4ad', backgroundColor: C.dangerBg, paddingVertical: 13, alignItems: 'center' },
  decoTxt: { color: C.danger, fontWeight: '800', fontSize: 15 },
  docIcone: { width: 44, height: 44, borderRadius: 14, backgroundColor: '#fbf6ea', alignItems: 'center', justifyContent: 'center' },
  champ: { borderWidth: 1, borderColor: C.lineStrong, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: C.ink },
  puce: { borderWidth: 1, borderColor: C.lineStrong, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  puceActive: { backgroundColor: C.navy, borderColor: C.navy },
  encadre: { backgroundColor: C.surface, borderRadius: 18, borderLeftWidth: 5, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: C.line },
});
