"use client";

import { useActionState } from "react";
import Link from "next/link";
import { addPrintToCart } from "@/app/cart/actions";
import { ORIGINAL_LINE_ID } from "@/lib/artwork";

const buttonClass =
  "inline-flex min-h-11 w-full items-center justify-center bg-foreground px-4 text-sm text-background disabled:opacity-60";

export function OriginalPurchase({ slug }: { slug: string }) {
  const [added, addToCart, adding] = useActionState(addPrintToCart, null);

  return (
    <form action={addToCart} className="mt-4 grid gap-4">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="printId" value={ORIGINAL_LINE_ID} />
      <input type="hidden" name="quantity" value="1" />
      {added?.error ? (
        <p role="alert" className="text-sm">
          {added.error}
        </p>
      ) : null}
      {added?.added ? (
        <p role="status" className="text-sm">
          Added to cart.{" "}
          <Link href="/cart" className="underline underline-offset-4">
            View cart
          </Link>
        </p>
      ) : null}
      <button type="submit" disabled={adding} className={buttonClass}>
        {adding ? "Adding…" : "Add original to cart"}
      </button>
    </form>
  );
}
