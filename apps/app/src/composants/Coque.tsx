import { NavLink, Outlet } from "react-router";
import { LogOut } from "lucide-react";
import { Logo, cn } from "@crm/ui";
import { deconnecter, useSession } from "../lib/session";
import { useMarque } from "../lib/marque";

const SITE_URL = (import.meta.env.VITE_SITE_URL as string | undefined) || "http://localhost:5179";

/** Mise en page de l'espace client : en-tête, navigation, contenu. */
export function Coque() {
  const { email } = useSession();
  const marque = useMarque();
  const lien = ({ isActive }: { isActive: boolean }) =>
    cn("rounded-md px-3 py-2 text-[15px] transition-colors", isActive ? "bg-ardoise text-principal" : "text-secondaire hover:text-principal");
  return (
    <div className="min-h-screen">
      <a href="#contenu" className="sr-only-focusable fixed left-4 top-4 z-50 rounded-md bg-citron px-4 py-2 font-medium text-graphite">Aller au contenu</a>
      <header className="border-b border-ardoise">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-4 px-6 py-4">
          <a href={SITE_URL} aria-label={`${marque}, retour au site`} className="mr-auto min-w-0 no-underline"><Logo nom={marque} /></a>
          <nav aria-label="Espace client" className="flex gap-1">
            <NavLink to="/devis" className={lien}>Mes devis</NavLink>
            <NavLink to="/missions" className={lien}>Mes missions</NavLink>
          </nav>
          <div className="flex items-center gap-3 text-sm text-secondaire">
            <span className="hidden sm:inline">{email}</span>
            <button type="button" onClick={deconnecter} className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-ardoise px-3 py-1.5 text-principal hover:border-citron hover:text-citron">
              <LogOut className="size-4" aria-hidden="true" /> Se déconnecter
            </button>
          </div>
        </div>
      </header>
      <main id="contenu" tabIndex={-1} className="mx-auto max-w-[1200px] px-6 py-10">
        <Outlet />
      </main>
    </div>
  );
}
