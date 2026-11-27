import { useState } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, FileUp } from "lucide-react";
import {
  Badge, Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Input, Label,
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow, formatDateCourte, formatEuros, toast, type Devis,
} from "@crm/ui";
import { pb, messageErreur } from "../../lib/pb";
import { useTitre } from "../../lib/marque";

const TEXTES = {
  titre: "Mes devis",
  intro: "Déposez votre devis signé : la mission démarre dès qu'il est validé.",
  bouton: "Déposer le devis signé",
  vide: "Aucun devis n'est encore associé à votre compte.",
  aide: "Votre devis est en cours de vérification. Il apparaîtra dans cette liste d'ici quelques minutes, avec son statut.",
};
const TYPES = ["application/pdf", "image/jpeg", "image/png"];
const MAX = 10 * 1024 * 1024;

function statutAffiche(d: Devis): string {
  if (d.statut_validation === "Validé") return "Validé";
  return d.fichier_signe ? d.statut_validation || "À traiter" : "En attente de signature";
}
function variante(s: string): "default" | "destructive" | "secondary" {
  return s === "Validé" ? "default" : s === "À vérifier" ? "destructive" : "secondary";
}

export function MesDevis() {
  useTitre("Mes devis ·");
  const qc = useQueryClient();
  const [cible, setCible] = useState<Devis | null>(null);
  const [fichier, setFichier] = useState<File | null>(null);
  const [erreurFichier, setErreurFichier] = useState("");
  const [envoye, setEnvoye] = useState(false);

  const devis = useInfiniteQuery({
    queryKey: ["mes-devis"],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => pb.collection("devis").getList<Devis>(pageParam, 50, { sort: "-date_devis,-created", expand: "id_prestation" }),
    getNextPageParam: (p) => (p.page < p.totalPages ? p.page + 1 : undefined),
  });
  // Jeton des fichiers protégés, renouvelé avant son expiration.
  const jeton = useQuery({ queryKey: ["jeton-fichiers"], queryFn: () => pb.files.getToken(), refetchInterval: 60_000 });

  const depot = useMutation({
    mutationFn: async ({ d, f }: { d: Devis; f: File }) => {
      const fd = new FormData();
      fd.append("fichier_signe", f);
      return pb.collection("devis").update(d.id, fd);
    },
    onSuccess: async () => {
      setCible(null); setFichier(null); setEnvoye(true);
      toast.success("Devis envoyé. Merci !");
      await qc.invalidateQueries({ queryKey: ["mes-devis"] });
    },
    onError: (e) => toast.error(messageErreur(e)),
  });

  function choisirFichier(f: File | null) {
    setErreurFichier("");
    if (f && !TYPES.includes(f.type)) { setErreurFichier("Format non accepté : choisissez un PDF, un JPG ou un PNG."); f = null; }
    else if (f && f.size > MAX) { setErreurFichier("Fichier trop lourd : 10 Mo au plus."); f = null; }
    setFichier(f);
  }

  /** Boutons d'une ligne : en fiche (mobile), pleine largeur, le libellé du dépôt passe à la ligne au lieu d'être coupé. */
  function actions(d: Devis, fiche: boolean) {
    const peutDeposer = d.statut_envoi === "Envoyé" && d.statut_validation !== "Validé";
    const cl = fiche ? "w-full whitespace-normal leading-snug" : undefined;
    return (
      <>
        {d.fichier && jeton.data && (
          <Button variant="outline" size="sm" className={cl} asChild>
            <a href={pb.files.getURL(d, d.fichier, { token: jeton.data })} target="_blank" rel="noopener noreferrer">
              <FileText aria-hidden="true" /> Voir le devis<span className="sr-only"> {d.reference}</span>
            </a>
          </Button>
        )}
        {peutDeposer && (
          <Button size="sm" className={cl} onClick={() => { setFichier(null); setErreurFichier(""); setCible(d); }}>
            <FileUp aria-hidden="true" /> {d.fichier_signe ? "Remplacer le devis signé" : TEXTES.bouton}<span className="sr-only"> {d.reference}</span>
          </Button>
        )}
        </>
    );
  }

  const lignes = devis.data?.pages.flatMap((p) => p.items) ?? [];
  const occupe = depot.isPending;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[39px] max-sm:text-3xl">{TEXTES.titre}</h1>
        <p className="mt-2 text-secondaire">{TEXTES.intro}</p>
      </div>

      {envoye && <div role="status" className="rounded-lg border border-ardoise bg-carte p-4 text-sm">{TEXTES.aide}</div>}
      {devis.isPending && <p role="status" className="text-secondaire">Chargement…</p>}
      {devis.isError && <p role="alert" className="text-corail">Impossible de charger vos devis.</p>}

      {devis.isSuccess && lignes.length === 0 && (
        <div className="rounded-lg border border-dashed border-ardoise p-10 text-center text-secondaire">
          <FileText className="mx-auto mb-3 size-8" aria-hidden="true" /><p>{TEXTES.vide}</p>
        </div>
      )}

      {lignes.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-ardoise max-sm:hidden">
          <Table>
            <caption className="sr-only">Liste de vos devis et de leur statut de validation</caption>
            <TableHeader>
              <TableRow>
                <TableHead>Référence</TableHead><TableHead>Prestation</TableHead><TableHead>Date</TableHead>
                <TableHead className="text-right">Montant TTC</TableHead><TableHead>Statut</TableHead>
                <TableHead><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lignes.map((d) => {
                const statut = statutAffiche(d);
                return (
                  <TableRow key={d.id}>
                    <TableCell className="font-medium">{d.reference || "En cours de lecture"}</TableCell>
                    <TableCell>{d.expand?.id_prestation?.nom ?? ""}</TableCell>
                    <TableCell>{formatDateCourte(d.date_devis)}</TableCell>
                    <TableCell className="text-right">{formatEuros(d.montant_ttc)}</TableCell>
                    <TableCell><Badge variant={variante(statut)}>{statut}</Badge></TableCell>
                    <TableCell className="text-right">
                      <div className="flex flex-wrap justify-end gap-2">
                        {actions(d, false)}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {lignes.length > 0 && (
        <ul className="flex flex-col gap-3 sm:hidden" aria-label="Vos devis">
          {lignes.map((d) => {
            const statut = statutAffiche(d);
            return (
              <li key={d.id} className="flex flex-col gap-3 rounded-lg border border-ardoise bg-carte p-4">
                <div className="flex items-start justify-between gap-3">
                  <span className="font-medium">{d.reference || "En cours de lecture"}</span>
                  <Badge variant={variante(statut)}>{statut}</Badge>
                </div>
                <p className="text-sm text-secondaire">{d.expand?.id_prestation?.nom ?? ""}</p>
                <p className="flex justify-between text-sm"><span className="text-secondaire">{formatDateCourte(d.date_devis)}</span><span className="font-medium">{formatEuros(d.montant_ttc)}</span></p>
                <div className="flex flex-col gap-2">{actions(d, true)}</div>
              </li>
            );
          })}
        </ul>
      )}

      {devis.hasNextPage && (
        <div><Button variant="outline" onClick={() => devis.fetchNextPage()} disabled={devis.isFetchingNextPage}>{devis.isFetchingNextPage ? "Chargement…" : "Afficher plus"}</Button></div>
      )}

      <Dialog open={cible !== null} onOpenChange={(v) => { if (!v && !occupe) setCible(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{TEXTES.bouton}{cible?.reference ? ` ${cible.reference}` : ""}</DialogTitle>
            <DialogDescription>Joignez votre devis signé, en PDF ou en photo. Nous vérifions la signature et les montants avant de lancer la mission.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="devis-fichier">Devis signé (PDF, JPG ou PNG)</Label>
            <Input id="devis-fichier" type="file" required aria-required="true" aria-describedby="devis-fichier-aide" aria-invalid={erreurFichier ? true : undefined}
              accept="application/pdf,image/jpeg,image/png" onChange={(e) => choisirFichier(e.target.files?.[0] ?? null)} />
            <p id="devis-fichier-aide" className="text-sm text-secondaire">Champ obligatoire. Le bouton d'envoi s'active une fois le fichier choisi.</p>
            {erreurFichier && <p role="alert" className="text-sm text-corail">{erreurFichier}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCible(null)} disabled={occupe}>Annuler</Button>
            <Button onClick={() => cible && fichier && depot.mutate({ d: cible, f: fichier })} disabled={!fichier || occupe}>{occupe ? "Envoi en cours…" : "Envoyer le devis"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
