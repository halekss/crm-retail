import { StrictMode, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, Navigate, RouterProvider } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@crm/ui";
import { Garde } from "./composants/Garde";
import { Coque } from "./composants/Coque";
import { Connexion } from "./pages/client/Connexion";
import { MotDePasse } from "./pages/client/MotDePasse";
import { MesDevis } from "./pages/client/MesDevis";
import { MesMissions } from "./pages/client/MesMissions";
import { useSession } from "./lib/session";
import "./styles.css";

// L'admin est chargé à la demande : un client ne télécharge pas ce code.
const Admin = lazy(() => import("./admin/Routes"));

function Accueil() {
  const { role } = useSession();
  return <Navigate to={role === "admin" ? "/admin" : role === "client" ? "/devis" : "/connexion"} replace />;
}

const routeur = createBrowserRouter([
  { path: "/", element: <Accueil /> },
  { path: "/connexion", element: <Connexion /> },
  { path: "/mot-de-passe", element: <MotDePasse /> },
  {
    element: <Garde role="client"><Coque /></Garde>,
    children: [
      { path: "/devis", element: <MesDevis /> },
      { path: "/missions", element: <MesMissions /> },
    ],
  },
  { path: "/admin/*", element: <Suspense fallback={<p role="status" className="p-8 text-secondaire">Chargement…</p>}><Admin /></Suspense> },
  { path: "*", element: <Navigate to="/" replace /> },
]);

const requetes = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true } } });

createRoot(document.getElementById("racine")!).render(
  <StrictMode>
    <QueryClientProvider client={requetes}>
      <RouterProvider router={routeur} />
      <Toaster theme="dark" position="top-center" richColors />
    </QueryClientProvider>
  </StrictMode>,
);
