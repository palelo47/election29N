import type { Metadata } from "next";
import { AdminPanel } from "@/features/porras/admin-panel";

export const metadata: Metadata = {
  title: "Administración de porras · Elecciones 29N",
  description: "Panel privado para crear y gestionar porras electorales.",
  robots: { index: false, follow: false },
};

export default function PorrasAdminPage() {
  return <AdminPanel />;
}
