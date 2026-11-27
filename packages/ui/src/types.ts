// Types des collections PocketBase.
export type Base = { id: string; created: string; updated: string; collectionId: string; collectionName: string; code?: string };

export type Prestation = Base & { nom: string; description: string; livrables: string; delai_indicatif: string; prix_base?: number };

export type StatutValidation = "" | "À traiter" | "Validé" | "À vérifier";

export type Devis = Base & {
  reference: string; fichier: string; fichier_signe: string; date_devis: string; montant_ht: number; montant_tva: number; montant_ttc: number;
  statut_envoi: "" | "À relire" | "Envoyé"; statut_validation: StatutValidation; id_prestation: string; id_client: string; id_contact: string;
  date_depot_signe?: string;
  expand?: { id_prestation?: Prestation };
};

export type Mission = Base & {
  nom_mission: string; description: string; date_debut: string; date_fin_prevue: string; statut: "En cours" | "Terminée" | "En pause" | "";
  id_client: string; budget?: number; expand?: { id_client?: { nom_entreprise: string } };
};
