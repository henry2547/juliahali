import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Loader2, ShieldCheck } from "lucide-react";

type AuthOAuth = {
  getAuthorizationDetails: (
    id: string
  ) => Promise<{ data: any; error: { message: string } | null }>;
  approveAuthorization: (
    id: string
  ) => Promise<{ data: any; error: { message: string } | null }>;
  denyAuthorization: (
    id: string
  ) => Promise<{ data: any; error: { message: string } | null }>;
};

function oauth(): AuthOAuth {
  // Beta API; not yet fully typed on the SDK version pinned here.
  return (supabase.auth as unknown as { oauth: AuthOAuth }).oauth;
}

export default function OAuthConsent() {
  const [params] = useSearchParams();
  const authorizationId = params.get("authorization_id") ?? "";
  const [details, setDetails] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!authorizationId) {
        setError("Missing authorization_id in the URL.");
        return;
      }
      const { data: sess } = await supabase.auth.getSession();
      if (!sess.session) {
        // Julia's landing page creates an anonymous session on join. Send them
        // there and preserve this consent URL so we return here after they join.
        const next = window.location.pathname + window.location.search;
        window.location.href = "/?next=" + encodeURIComponent(next);
        return;
      }
      const { data, error } = await oauth().getAuthorizationDetails(authorizationId);
      if (!active) return;
      if (error) {
        setError(error.message);
        return;
      }
      const immediate = data?.redirect_url ?? data?.redirect_to;
      if (immediate && !data?.client) {
        window.location.href = immediate;
        return;
      }
      setDetails(data);
    })();
    return () => {
      active = false;
    };
  }, [authorizationId]);

  async function decide(approve: boolean) {
    setBusy(true);
    const { data, error } = approve
      ? await oauth().approveAuthorization(authorizationId)
      : await oauth().denyAuthorization(authorizationId);
    if (error) {
      setBusy(false);
      setError(error.message);
      return;
    }
    const target = data?.redirect_url ?? data?.redirect_to;
    if (!target) {
      setBusy(false);
      setError("The authorization server did not return a redirect URL.");
      return;
    }
    window.location.href = target;
  }

  if (error) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md w-full space-y-4 text-center">
          <h1 className="text-2xl font-semibold">Can't authorize right now</h1>
          <p className="text-muted-foreground">{error}</p>
          <Button variant="outline" onClick={() => (window.location.href = "/")}>
            Return home
          </Button>
        </div>
      </main>
    );
  }

  if (!details) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
          Loading authorization…
        </div>
      </main>
    );
  }

  const clientName = details.client?.name ?? "an app";
  const redirectUri =
    details.client?.redirect_uri ??
    details.client?.redirect_uris?.[0] ??
    details.redirect_uri ??
    null;
  const scopes: string[] = details.scopes ?? details.requested_scopes ?? [];

  return (
    <main className="min-h-screen flex items-center justify-center p-6 bg-background">
      <div className="max-w-md w-full space-y-6 border border-border rounded-2xl bg-card p-6 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="bg-primary/10 text-primary p-2 rounded-full">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold leading-tight">
              Connect {clientName} to Julia
            </h1>
            <p className="text-xs text-muted-foreground">
              This lets {clientName} use Julia as you.
            </p>
          </div>
        </div>

        <div className="space-y-3 text-sm">
          <p>
            {clientName} will be able to call Julia's enabled tools while you
            are signed in — for example listing rooms you can see, reading
            recent messages, viewing your saved messages, and posting on your
            behalf.
          </p>
          {redirectUri && (
            <p className="text-xs text-muted-foreground break-all">
              Redirect: {redirectUri}
            </p>
          )}
          {scopes.length > 0 && (
            <ul className="text-xs text-muted-foreground list-disc pl-4">
              {scopes.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          )}
          <p className="text-xs text-muted-foreground">
            This does not bypass Julia's community rules or access controls.
          </p>
        </div>

        <div className="flex gap-3 justify-end">
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => decide(false)}
          >
            Cancel
          </Button>
          <Button disabled={busy} onClick={() => decide(true)}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Approve"}
          </Button>
        </div>
      </div>
    </main>
  );
}
