import { getAuthContext } from "@/lib/authz/context";
import { signOut } from "@/app/(auth)/login/actions";

/** "Sign out" in the minimal header, shown only when someone is signed in. */
export async function HeaderSignOut() {
  const ctx = await getAuthContext();
  if (!ctx) return null;
  return (
    <form action={signOut}>
      <button type="submit" className="text-ink-muted hover:text-danger-700">Sign out</button>
    </form>
  );
}
