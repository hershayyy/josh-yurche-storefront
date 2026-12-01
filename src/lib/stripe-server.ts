import "server-only";
import Stripe from "stripe";
import { AdminError } from "@/lib/admin-error";
import { stripeKeyError } from "@/lib/store-mode";

let client: Stripe | null = null;
let clientKey = "";

export function stripeClient(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
  const keyError = stripeKeyError();

  if (keyError) throw new AdminError(keyError);

  if (!client || clientKey !== key) {
    client = new Stripe(key);
    clientKey = key;
  }

  return client;
}

export function stripeWebhookSecret(): string {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? "";

  if (!secret) {
    throw new Error("Set STRIPE_WEBHOOK_SECRET before accepting Stripe webhooks.");
  }

  return secret;
}
