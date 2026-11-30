import { Redirect } from 'expo-router';
import { View } from 'react-native';
import { Chargement } from '@/components/ui';
import Domiciliation from '@/espace/Domiciliation';
import Equipe from '@/espace/Equipe';
import Locataire from '@/espace/Locataire';
import Proprietaire from '@/espace/Proprietaire';
import { useAuth } from '@/lib/auth';
import { C } from '@/lib/theme';

// Espace client natif : l'écran affiché dépend du profil connecté.
export default function Espace() {
  const { pret, user } = useAuth();
  if (!pret)
    return (
      <View style={{ flex: 1, backgroundColor: C.ground, justifyContent: 'center' }}>
        <Chargement />
      </View>
    );
  if (!user) return <Redirect href="/connexion" />;
  // key : changement de compte (v255) -> l'espace se recharge entièrement
  if (user.role === 'locataire') return <Locataire key={user.id} />;
  if (user.role === 'proprietaire') return <Proprietaire key={user.id} />;
  if (user.role === 'domiciliation') return <Domiciliation key={user.id} />;
  return <Equipe />;
}
