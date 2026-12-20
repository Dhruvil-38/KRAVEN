import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { Alert, Card, EmptyState } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Stores" };

type Store = { code: string; name: string; address_line1: string; address_line2: string | null; city: string; state: string; pincode: string; phone: string | null };

export default async function StoresPage() {
  const supabase = await createClient();
  // list_public_stores exposes storefront fields of ACTIVE branches only.
  const { data, error } = await supabase.rpc("list_public_stores");
  const stores = (data ?? []) as Store[];

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-2xl font-semibold tracking-tight text-brand-800">Our stores</h1>
      <p className="mt-1 text-sm text-ink-muted">Visit any KRAVEN branch near you.</p>
      <div className="mt-6">
        {error ? (
          <Alert>Store locations could not be loaded right now. Please try again shortly.</Alert>
        ) : stores.length === 0 ? (
          <Card><EmptyState title="No stores are open yet">Check back soon.</EmptyState></Card>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {stores.map((s) => (
              <li key={s.code}>
                <Card className="h-full p-4">
                  <h2 className="font-semibold text-ink">{s.name}</h2>
                  <address className="mt-2 text-sm not-italic text-ink-muted">
                    {s.address_line1}
                    {s.address_line2 && <><br />{s.address_line2}</>}
                    <br />{s.city}, {s.state} {s.pincode}
                  </address>
                  {s.phone && (
                    <a className="mt-3 inline-block text-sm font-medium text-brand-700 hover:underline" href={`tel:${s.phone}`}>
                      {s.phone}
                    </a>
                  )}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
