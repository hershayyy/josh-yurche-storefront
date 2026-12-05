import type { Metadata } from "next";
import { CommissionForm } from "@/components/commission-form";
import { PageShell, PageTitle } from "@/components/page-shell";

export const metadata: Metadata = {
  title: "Commissions",
  description: "Request a commission from Josh Yurche.",
};

export default function CommissionsPage() {
  return (
    <PageShell narrow>
      <PageTitle>Commissions</PageTitle>
      <p className="mt-4 text-base leading-7">
        Tell Josh about a project. He replies by email.
      </p>
      <CommissionForm />
    </PageShell>
  );
}
