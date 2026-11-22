import { ContenuInfos } from '../infos/[page]';

// v1.3 : onglet « Gestion locative », affiché à la place de VEFA quand aucun
// programme neuf n'est présenté (programme en stand-by dans l'extranet).
export default function OngletGestion() {
  return <ContenuInfos page="gestion-locative" onglet />;
}
