"use server";

import { sendCommissionRequest } from "@/lib/commission-email";

export type CommissionFormState = { ok: true } | { ok: false; error: string } | null;

export async function submitCommissionRequest(
  _state: CommissionFormState,
  formData: FormData,
): Promise<CommissionFormState> {
  try {
    return await sendCommissionRequest(formData);
  } catch {
    console.error("Commission request failed");
    return { ok: false, error: "The request could not be sent. Your details are still here." };
  }
}
