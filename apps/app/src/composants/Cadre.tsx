import type { ReactNode } from "react";
import { Logo } from "@crm/ui";
import { useMarque } from "../lib/marque";

/** Petit cadre centré des pages de connexion. */
export function Cadre({ titre, intro, children }: { titre: string; intro?: string; children: ReactNode }) {
  const marque = useMarque();
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-[440px] rounded-[var(--radius-carte)] border border-ardoise bg-carte p-8">
        <Logo nom={marque} className="mb-8 block" />
        <h1 className="text-[30px]">{titre}</h1>
        {intro && <p className="mt-3 text-secondaire">{intro}</p>}
        <div className="mt-8">{children}</div>
      </div>
    </main>
  );
}
