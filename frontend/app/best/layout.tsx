import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Bästa i Helsingborg",
  description: "Handplockade listor över de bästa platserna i Helsingborg — besökta mot en checklista och bedömda av verifierade kunder. Ingen kan betala för att komma med.",
};

export default function BestLayout({ children }: { children: React.ReactNode }) {
  return children;
}
