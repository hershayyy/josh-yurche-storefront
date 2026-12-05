import "server-only";
import { emailFromAddress } from "@/lib/order-email";
import {
  commissionMessage,
  isEmail,
  parseCommissionRequest,
} from "@/lib/commission-request";

const RESEND_URL = "https://api.resend.com/emails";
const SEND_ERROR = "The request could not be sent. Your details are still here.";

export async function sendCommissionRequest(
  formData: FormData,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = parseCommissionRequest(formData);
  if (!parsed.ok) return parsed;

  const to = process.env.COMMISSION_REQUEST_TO?.trim() ?? "";
  const from = emailFromAddress(process.env.ORDER_EMAIL_FROM);
  const apiKey = process.env.RESEND_API_KEY?.trim() ?? "";

  if (!isEmail(to) || !from || !apiKey.startsWith("re_")) {
    console.error("Commission email is not configured");
    return { ok: false, error: SEND_ERROR };
  }

  const preview = process.env.VERCEL_ENV === "preview";
  const draft = commissionMessage(parsed.request, preview);
  const accepted = await postResend(apiKey, {
    from,
    to,
    replyTo: parsed.request.email,
    subject: draft.subject,
    text: draft.text,
    html: draft.html,
  });

  if (!accepted) {
    console.error("Commission email was not accepted");
    return { ok: false, error: SEND_ERROR };
  }

  return { ok: true };
}

async function postResend(
  apiKey: string,
  message: {
    from: string;
    to: string;
    replyTo: string;
    subject: string;
    text: string;
    html: string;
  },
) {
  let response: Response;

  try {
    response = await fetch(RESEND_URL, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: message.from,
        to: [message.to],
        reply_to: message.replyTo,
        subject: message.subject,
        text: message.text,
        html: message.html,
      }),
    });
  } catch {
    return false;
  }

  if (!response.ok) return false;

  try {
    const payload = (await response.json()) as { id?: unknown };
    return typeof payload.id === "string" && payload.id.length > 0;
  } catch {
    return false;
  }
}
