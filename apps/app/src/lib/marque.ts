import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { pb } from "./pb";

/** Nom commercial de l'émetteur (table « emetteur », réglable dans Réglages > Émetteur). */
export function useMarque(): string {
  const q = useQuery({ queryKey: ["marque"], staleTime: Infinity, queryFn: () => pb.send<{ nom: string }>("/api/public/marque", {}) });
  return q.data?.nom ?? "";
}

/** Titre de l'onglet : « texte nom-commercial » (ex. « Devis · Admin Acme »). */
export function useTitre(texte: string) {
  const marque = useMarque();
  useEffect(() => { document.title = `${texte} ${marque}`.trim(); }, [texte, marque]);
}
