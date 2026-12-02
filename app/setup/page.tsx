import { redirect } from "next/navigation";
import { isLocalWorkbenchMode } from "@/lib/local-workbench-mode";
import LegacySetupScreen from "@/components/LegacySetupScreen";

export const dynamic = "force-dynamic";

export default function SetupPage() {
  if (isLocalWorkbenchMode()) redirect("/dashboard");
  return <LegacySetupScreen />;
}
