export type StoreTarget = "local" | "preview" | "production";

export type StoreEnv = NodeJS.ProcessEnv;

const TEST_SESSION = /^cs_test_[A-Za-z0-9]+$/;
const LIVE_SESSION = /^cs_live_[A-Za-z0-9]+$/;

export function storeTarget(env: StoreEnv = process.env): StoreTarget {
  if (env.VERCEL_ENV === "production") return "production";
  if (env.VERCEL_ENV === "preview") return "preview";
  return "local";
}

/**
 * Sandbox checkout stays available locally and on Preview.
 * Production stays closed until CHECKOUT_OPEN=yes, which blocks new Checkout Sessions.
 * A closed Production store still processes verified live webhooks for sessions that already exist.
 */
export function checkoutOpen(env: StoreEnv = process.env): boolean {
  if (storeTarget(env) !== "production") return true;
  return env.CHECKOUT_OPEN === "yes";
}

export function stripeKeyKind(key: string | undefined): "test" | "live" | "missing" {
  const value = key?.trim() ?? "";
  if (value.startsWith("sk_test_") || value.startsWith("rk_test_")) return "test";
  if (value.startsWith("sk_live_") || value.startsWith("rk_live_")) return "live";
  return "missing";
}

export function stripeKeyError(env: StoreEnv = process.env): string | null {
  const kind = stripeKeyKind(env.STRIPE_SECRET_KEY);
  if (storeTarget(env) === "production") {
    if (kind !== "live") return "Set STRIPE_SECRET_KEY to a live secret key on Production.";
    return null;
  }
  if (kind === "live") {
    return "Live Stripe keys are not enabled on this deployment. Use a test secret key.";
  }
  if (kind !== "test") return "Set STRIPE_SECRET_KEY to a Stripe test secret key.";
  return null;
}

/**
 * Preview and Production must name their own store. A shared database URL is
 * refused when the scope does not match the deployment.
 */
export function storeScopeError(env: StoreEnv = process.env): string | null {
  const target = storeTarget(env);
  const scope = env.STORE_SCOPE?.trim() ?? "";

  if (target === "local") {
    if (scope === "preview" || scope === "production") {
      return "Unset STORE_SCOPE on this computer. Local orders stay in .data and are not a hosted store.";
    }
    return null;
  }

  if (target === "preview" && scope === "preview") return null;
  if (target === "production" && scope === "production") return null;

  if (target === "preview") {
    return "Set STORE_SCOPE=preview on Preview, with the Preview Postgres database and Blob store. Do not reuse Production.";
  }

  return "Set STORE_SCOPE=production on Production, with its own Postgres database and Blob store. Do not reuse Preview.";
}

export function isAcceptedSessionId(id: string, env: StoreEnv = process.env): boolean {
  if (id.length > 120) return false;
  return storeTarget(env) === "production" ? LIVE_SESSION.test(id) : TEST_SESSION.test(id);
}

/**
 * Signature is already verified.
 * Closed Production checkout still accepts a live event for a session that
 * already exists. createCartCheckout refuses to create a new session.
 * Preview and local accept sandbox events only.
 */
export function liveEventDecision(
  livemode: boolean,
  env: StoreEnv = process.env,
): "ok" | "reject" {
  const production = storeTarget(env) === "production";
  if (!production) return livemode ? "reject" : "ok";
  if (!livemode) return "reject";
  return "ok";
}
