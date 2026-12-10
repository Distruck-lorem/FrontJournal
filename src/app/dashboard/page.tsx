import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { JournalApp } from "@/components/journal/JournalApp";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    redirect("/auth/sign-in");
  }

  return <JournalApp initialTab="dashboard" />;
}
