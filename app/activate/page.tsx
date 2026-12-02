import { redirect } from "next/navigation";
import { isLocalWorkbenchMode } from "@/lib/local-workbench-mode";
import LegacyActivationScreen from "@/components/LegacyActivationScreen";

export const dynamic = "force-dynamic";

export default function ActivatePage() {
  if (isLocalWorkbenchMode()) redirect("/dashboard");
  return <LegacyActivationScreen />;
}
