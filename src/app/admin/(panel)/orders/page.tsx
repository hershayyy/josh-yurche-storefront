import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageTitle } from "@/components/page-shell";
import { requireAdmin } from "@/lib/admin-auth";
import { formatPrice } from "@/lib/artwork";
import { chargedOrderTotalCents, emailDeliveryProblem, orderTaxCents } from "@/lib/order-email";
import {
  fulfillmentState,
  orderPackages,
  packageGroups,
  type OrderPackage,
} from "@/lib/order-packages";
import { lineItemLabel, lineOfferLabel, type PrintOrder } from "@/lib/order-status";
import { listPaidOrders } from "@/lib/orders";
import { isTestOrder, parseSalesRange, salesReport, type SalesTotals } from "@/lib/sales";
import { packageRates } from "@/lib/shipping-rate";
import { storeTarget } from "@/lib/store-mode";

export const metadata: Metadata = {
  title: "Paid orders",
};

const paidDate = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

type PaidOrdersPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default function PaidOrdersPage({ searchParams }: PaidOrdersPageProps) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading paid orders…</p>}>
      <PaidOrders searchParams={searchParams} />
    </Suspense>
  );
}

function one(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

async function PaidOrders({ searchParams }: PaidOrdersPageProps) {
  await connection();
  await requireAdmin();
  const query = await searchParams;
  const range = parseSalesRange(one(query.from), one(query.to));
  const orders = await listPaidOrders();
  const rates = packageRates();
  const report = salesReport(orders, range);
  const exportQuery = new URLSearchParams();
  if (range.from) exportQuery.set("from", range.from);
  if (range.to) exportQuery.set("to", range.to);
  const exportHref = exportQuery.size
    ? `/admin/orders/export?${exportQuery.toString()}`
    : "/admin/orders/export";

  const requestedStatus = one(query.status);
  const status = requestedStatus === "shipped" || requestedStatus === "all" ? requestedStatus : "open";
  const sort = one(query.sort) === "newest" ? "newest" : "oldest";
  const queue = orders.map((order) => {
    const packages = orderPackages(order, rates);
    const tracking = order.packageTracking ?? [];
    const progress = order.shippedAt ? "shipped" : fulfillmentState(packages, tracking);
    return { order, packages, progress };
  });
  const visible = queue.filter(({ progress }) =>
    status === "all" || (progress === "shipped") === (status === "shipped"),
  );
  visible.sort((a, b) => {
    const difference =
      Date.parse(a.order.paidAt ?? a.order.createdAt) -
      Date.parse(b.order.paidAt ?? b.order.createdAt);
    return (sort === "newest" ? -difference : difference) || a.order.id.localeCompare(b.order.id);
  });
  const isProduction = storeTarget() === "production";
  const open = queue.filter(({ order, progress }) =>
    progress !== "shipped" && (!isProduction || !isTestOrder(order)),
  );
  const quantities = new Map<string, { title: string; item: string; quantity: number }>();
  for (const { order, packages } of open) {
    const groups = packageGroups(packages, order.packageTracking ?? []);
    for (const { lines } of [...groups.pack, ...groups.hold]) {
      for (const line of lines) {
        const item = lineItemLabel(line);
        const key = JSON.stringify([line.artworkSlug, line.artworkTitle, item]);
        const row = quantities.get(key);
        if (row) row.quantity += line.quantity;
        else quantities.set(key, { title: line.artworkTitle, item, quantity: line.quantity });
      }
    }
  }
  const rows = [...quantities].sort(([, a], [, b]) =>
    a.title.localeCompare(b.title) || a.item.localeCompare(b.item, "en", { numeric: true }),
  );

  return (
    <>
      <PageTitle>Paid orders</PageTitle>
      <section className="mt-6 border border-line p-4" aria-labelledby="open-orders-heading">
        <h2 id="open-orders-heading" className="font-serif text-xl tracking-tight">
          Open orders <span className="tabular-nums">({open.length})</span>
        </h2>
        <p className="mt-1 text-sm leading-6 text-muted">
          {isProduction ? "Live orders only. " : ""}
          Includes pre-orders on hold and items left on partly shipped orders.
        </p>
        {rows.length ? (
          <table className="mt-3 w-full text-left text-sm">
            <thead className="border-b border-line">
              <tr>
                <th scope="col" className="py-2 pr-3">Artwork</th>
                <th scope="col" className="py-2 pr-3">Type and size</th>
                <th scope="col" className="py-2 text-right">Qty to ship</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map(([key, row]) => (
                <tr key={key}>
                  <td className="py-2 pr-3">{row.title}</td>
                  <td className="py-2 pr-3">{row.item}</td>
                  <td className="py-2 text-right tabular-nums">{row.quantity}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="mt-3 text-sm text-muted">Nothing waiting to ship.</p>}
      </section>

      <form method="get" className="mt-6 flex flex-wrap items-end gap-3">
        {range.from ? <input type="hidden" name="from" value={range.from} /> : null}
        {range.to ? <input type="hidden" name="to" value={range.to} /> : null}
        <label className="grid gap-1 text-sm">
          Shipping status
          <select name="status" defaultValue={status} className="min-h-11 border border-line bg-background px-3">
            <option value="open">Open</option>
            <option value="shipped">Shipped</option>
            <option value="all">All</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          Paid date
          <select name="sort" defaultValue={sort} className="min-h-11 border border-line bg-background px-3">
            <option value="oldest">Oldest first</option>
            <option value="newest">Newest first</option>
          </select>
        </label>
        <button type="submit" className="min-h-11 border border-line px-4 text-sm">
          Apply
        </button>
      </form>
      {visible.length === 0 ? (
        <p className="mt-6 text-sm text-muted">No {status === "all" ? "paid" : status} orders.</p>
      ) : (
        <ul className="mt-6 divide-y divide-line border-y border-line">
          {visible.map(({ order, packages, progress }) => (
            <PaidOrder key={order.id} order={order} packages={packages} progress={progress} />
          ))}
        </ul>
      )}
      <SalesSummary
        from={range.from ?? ""}
        to={range.to ?? ""}
        live={report.live}
        test={report.test}
        exportHref={exportHref}
        status={status}
        sort={sort}
      />
    </>
  );
}

function SalesSummary({
  from,
  to,
  live,
  test,
  exportHref,
  status,
  sort,
}: {
  from: string;
  to: string;
  live: SalesTotals;
  test: SalesTotals;
  exportHref: string;
  status: string;
  sort: string;
}) {
  return (
    <section className="mt-8">
      <h2 className="text-xs uppercase tracking-[0.16em] text-muted">Sales</h2>
      <form method="get" className="mt-3 grid gap-4">
        <input type="hidden" name="status" value={status} />
        <input type="hidden" name="sort" value={sort} />
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm" htmlFor="sales-from">
            From
            <input
              id="sales-from"
              name="from"
              type="date"
              defaultValue={from}
              className="mt-2 w-full border border-line bg-background px-3 py-3 text-base"
            />
          </label>
          <label className="text-sm" htmlFor="sales-to">
            To
            <input
              id="sales-to"
              name="to"
              type="date"
              defaultValue={to}
              className="mt-2 w-full border border-line bg-background px-3 py-3 text-base"
            />
          </label>
        </div>
        <p className="text-sm leading-6 text-muted">Dates use UTC, matching the paid time on each order.</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <button
            type="submit"
            className="inline-flex min-h-11 items-center border border-line px-4 text-sm"
          >
            Show sales
          </button>
          <Link
            href={exportHref}
            className="inline-flex min-h-11 items-center text-sm underline underline-offset-4"
          >
            Download CSV
          </Link>
        </div>
      </form>
      <p className="mt-4 text-sm leading-6 text-muted">
        The CSV is live sales for these dates, with one row per print line. Test
        orders and customer addresses are left out.
      </p>
      <Totals heading="Live sales" note="Test orders are not included." totals={live} />
      <Totals
        heading="Test orders"
        note="Stripe test mode. These totals stay out of live sales."
        totals={test}
      />
    </section>
  );
}

function Totals({
  heading,
  note,
  totals,
}: {
  heading: string;
  note: string;
  totals: SalesTotals;
}) {
  return (
    <section className="mt-6">
      <h3 className="font-serif text-xl tracking-tight">{heading}</h3>
      <p className="mt-1 text-sm leading-6 text-muted">{note}</p>
      <dl className="mt-3 grid gap-3 text-sm">
        <div className="flex items-baseline justify-between gap-4">
          <dt>Paid orders</dt>
          <dd className="tabular-nums">{totals.orderCount}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt>Prints sold</dt>
          <dd className="tabular-nums">{totals.printsSold}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt>Print sales</dt>
          <dd className="tabular-nums">{formatPrice(totals.printSalesCents / 100)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt>Originals sold</dt>
          <dd className="tabular-nums">{totals.originalsSold}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt>Original sales</dt>
          <dd className="tabular-nums">{formatPrice(totals.originalSalesCents / 100)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt>Shipping collected</dt>
          <dd className="tabular-nums">{formatPrice(totals.shippingCents / 100)}</dd>
        </div>
      </dl>
    </section>
  );
}

function PaidOrder({
  order,
  packages,
  progress,
}: {
  order: PrintOrder;
  packages: OrderPackage[];
  progress: ReturnType<typeof fulfillmentState>;
}) {
  const address = order.shippingAddress;

  return (
    <li className="py-5 text-sm leading-6">
      {isTestOrder(order) ? (
        <p className="text-xs uppercase tracking-[0.16em] text-muted">Test order</p>
      ) : null}
      <PackageSummary order={order} packages={packages} shipped={progress === "shipped"} />
      {progress === "shipped" ? <p className="mt-3">Shipped</p> : null}
      {progress === "partial" ? <p className="mt-3">Partly shipped</p> : null}
      {emailDeliveryProblem(order.emailNotices) === "failed" ? (
        <p className="mt-3">Email not sent</p>
      ) : null}
      {emailDeliveryProblem(order.emailNotices) === "sending" ? (
        <p className="mt-3">Email is still sending</p>
      ) : null}
      <p className="mt-3 text-muted">
        {order.paidAt ? `${paidDate.format(new Date(order.paidAt))} UTC` : "Paid"}
      </p>
      <Link
        href={`/admin/orders/${order.id}`}
        className="mt-2 inline-flex min-h-11 items-center underline underline-offset-4"
      >
        Open
      </Link>
      {order.email ? <p className="mt-3">{order.email}</p> : null}
      {address ? (
        <address className="mt-1 not-italic">
          {address.name}
          <br />
          {address.line1}
          {address.line2 ? (
            <>
              <br />
              {address.line2}
            </>
          ) : null}
          <br />
          {address.city}, {address.state} {address.postalCode}
        </address>
      ) : null}
    </li>
  );
}

function PackageSummary({
  order,
  packages,
  shipped,
}: {
  order: PrintOrder;
  packages: OrderPackage[];
  shipped: boolean;
}) {
  const titles = [...new Set(packages.flatMap((item) => item.lines.map((line) => line.artworkTitle)))];
  const groups = shipped
    ? { pack: [], hold: [], shipped: packages }
    : packageGroups(packages, order.packageTracking ?? []);
  const numbers = new Map(packages.map((item, index) => [item.id, index + 1]));
  const taxCents = orderTaxCents(order);

  return (
    <>
      <p className="font-serif text-xl tracking-tight">
        {titles.length === 1 ? titles[0] : "Print order"}
      </p>
      {order.shippingChoice === "ship-as-available" ? (
        <p className="mt-2">Ship as available</p>
      ) : null}
      {order.shippingChoice === "wait-together" ? (
        <p className="mt-2">Wait and ship together</p>
      ) : null}
      <PackageSection heading="Pack" packages={groups.pack} numbers={numbers} />
      <PackageSection heading="Hold" packages={groups.hold} numbers={numbers} />
      <PackageSection heading="Shipped" packages={groups.shipped} numbers={numbers} />
      <p className="mt-3 tabular-nums">Shipping {formatPrice(order.shippingCents / 100)}</p>
      {taxCents === null ? null : (
        <p className="tabular-nums">Tax {formatPrice(taxCents / 100)}</p>
      )}
      <p className="tabular-nums">Total {formatPrice(chargedOrderTotalCents(order) / 100)}</p>
    </>
  );
}

function PackageSection({
  heading,
  packages,
  numbers,
}: {
  heading: "Pack" | "Hold" | "Shipped";
  packages: OrderPackage[];
  numbers: Map<string, number>;
}) {
  if (packages.length === 0) return null;

  return (
    <section className="mt-4">
      <h2 className="text-xs uppercase tracking-[0.16em] text-muted">{heading}</h2>
      {packages.map((item) => (
        <PackageBlock
          key={item.id}
          item={item}
          heading={heading}
          label={numbers.size > 1 ? `Package ${numbers.get(item.id) ?? 1}` : null}
        />
      ))}
    </section>
  );
}

function PackageBlock({
  item,
  heading,
  label,
}: {
  item: OrderPackage;
  heading: "Pack" | "Hold" | "Shipped";
  label: string | null;
}) {
  const timing =
    heading === "Shipped"
      ? null
      : item.lines.every((line) => line.kind === "original")
        ? "Ships in its own package"
        : heading === "Pack"
          ? "Ready to ship"
          : item.shipWindow || "Ship window not set";

  return (
    <div className="mt-3 min-w-0">
      {label ? <p>{label}</p> : null}
      {timing ? <p className="break-words">{timing}</p> : null}
      <ul className="mt-2 grid gap-3">
        {item.lines.map((line) => (
          <li key={`${line.artworkSlug}-${line.printId}-${line.quantity}`}>
            <p>{line.artworkTitle}</p>
            <p>
              {lineItemLabel(line)} · Qty {line.quantity}
            </p>
            <p>{lineOfferLabel(line)}</p>
            {heading !== "Shipped" && line.shipWindow && line.shipWindow !== item.shipWindow ? (
              <p className="break-words">{line.shipWindow}</p>
            ) : null}
            <p className="tabular-nums">
              {formatPrice((line.unitPriceCents * line.quantity) / 100)}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
