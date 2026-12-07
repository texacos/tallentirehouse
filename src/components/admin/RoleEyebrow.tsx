import { useAuth } from "@/lib/auth";
import { roleLabel } from "@/lib/admin-navigation";

/** Small heading above dashboard titles: the signed-in person's highest role. */
export function RoleEyebrow() {
  const { roles } = useAuth();
  return <>{roleLabel(roles)}</>;
}
