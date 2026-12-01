import { AdminError } from "@/lib/admin-error";
import { stripeClient, stripeWebhookSecret } from "@/lib/stripe-server";
import { handleStripeEvent } from "@/lib/print-checkout";
import { liveEventDecision } from "@/lib/store-mode";

export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature");

  if (!signature) return new Response("Missing Stripe signature", { status: 400 });

  const payload = await request.text();
  let event;

  try {
    event = stripeClient().webhooks.constructEvent(payload, signature, stripeWebhookSecret());
  } catch (error) {
    if (error instanceof AdminError) return new Response("Stripe is not configured", { status: 500 });
    return new Response("Invalid Stripe signature", { status: 400 });
  }

  const decision = liveEventDecision(event.livemode);
  if (decision === "reject") {
    return new Response(
      event.livemode ? "Live mode is not enabled" : "Test mode is not accepted on Production",
      { status: 400 },
    );
  }

  try {
    await handleStripeEvent(event);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Stripe webhook failed");
    return new Response("Webhook failed", { status: 500 });
  }

  return new Response("ok");
}
