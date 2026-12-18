#!/usr/bin/env python3
"""Seed one realistic week of register sales (last 7 days) through the real
public sales action, so the Dashboard 'Revenue · last 7 days' chart has data
for every day.

Dev utility — not part of the deployed app:
- Uses the exact backend money math (Decimal, pro-rata discount VAT,
  ROUND_HALF_UP) so payments match the server total to the cent.
- Deterministic idempotency keys: re-running is a safe no-op (the server
  returns the original sale).
- Respects live stock levels.

Usage: python3 scripts/seed_week_sales.py [base-url]
"""

import json
import sys
import urllib.request
from datetime import date, timedelta
from decimal import Decimal, ROUND_HALF_UP

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5173/api/my"
CENT = Decimal("0.01")


def money_round(d):
    return d.quantize(CENT, rounding=ROUND_HALF_UP)


def api(path, payload=None):
    url = f"{BASE}/{path}"
    if payload is None:
        req = urllib.request.Request(url)
    else:
        req = urllib.request.Request(
            url, data=json.dumps(payload).encode(), method="POST",
            headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        body = json.load(resp)
    if isinstance(body, dict) and "body" in body:
        body = body["body"]
    if not body.get("success"):
        raise RuntimeError(f"{path}: {body.get('error')}")
    return body["data"]


def compute_total(lines, discount):
    """Mirror sales/sales create_sale exactly."""
    line_nets = [money_round(q * p) for (pid, q, p, rate) in lines]
    subtotal = money_round(sum(line_nets, Decimal("0")))
    d = min(discount, subtotal)
    s = sum(line_nets, Decimal("0"))
    tax = Decimal("0")
    for net, (_, _, _, rate) in zip(line_nets, lines):
        share = (d * net / s) if s > 0 else Decimal("0")
        tax += money_round((net - share) * rate / 100)
    tax = money_round(tax)
    total = money_round(subtotal - d + tax)
    return total


def main():
    products = api("catalog/products?status=active&page_size=200")["items"]
    catalog = {p["id"]: (Decimal(str(p["sale_price"])), Decimal(str(p["tax_rate"])), Decimal(str(p["stock"])))
               for p in products if p["stock"] > 0}

    # day offset -> [(customer_id or None, [(product_id, qty)], discount, method, HH, MM)]
    plans = {
        6: [  # Saturday
            (None, [(1, 1), (16, 2)], Decimal("0"), "cash", 9, 41),
            (2, [(9, 2), (10, 2)], Decimal("1.50"), "card", 11, 18),
            (3, [(7, 10), (8, 8)], Decimal("5"), "transfer", 15, 3),
            (None, [(5, 1)], Decimal("0"), "cash", 17, 26),
        ],
        5: [  # Sunday
            (None, [(14, 2)], Decimal("0"), "card", 10, 5),
            (1, [(12, 1), (7, 2)], Decimal("0"), "cash", 11, 47),
            (None, [(13, 1)], Decimal("0"), "cash", 16, 20),
        ],
        4: [  # Monday
            (3, [(6, 6), (4, 6)], Decimal("4"), "transfer", 8, 52),
            (None, [(16, 1), (7, 1)], Decimal("0"), "cash", 12, 30),
            (2, [(11, 1)], Decimal("0"), "card", 17, 15),
        ],
        3: [  # Tuesday
            (None, [(8, 2)], Decimal("0"), "cash", 9, 20),
            (1, [(10, 3)], Decimal("1.00"), "card", 13, 40),
            (3, [(15, 12)], Decimal("8"), "transfer", 16, 10),
        ],
        2: [  # Wednesday
            (None, [(5, 2), (4, 1)], Decimal("0"), "cash", 10, 12),
            (2, [(2, 1)], Decimal("0"), "card", 14, 33),
            (None, [(14, 1), (16, 1)], Decimal("0"), "cash", 17, 48),
        ],
        1: [  # Thursday
            (3, [(13, 4), (6, 3)], Decimal("3"), "transfer", 8, 30),
            (None, [(3, 1), (7, 2)], Decimal("0"), "cash", 11, 55),
            (None, [(9, 1)], Decimal("0"), "card", 15, 20),
            (1, [(8, 1), (5, 1)], Decimal("0"), "cash", 18, 2),
        ],
        0: [  # Friday (today)
            (3, [(15, 6), (7, 5)], Decimal("2.50"), "transfer", 10, 5),
            (2, [(12, 1), (14, 1)], Decimal("0"), "card", 12, 18),
            (None, [(13, 2), (16, 1)], Decimal("0"), "cash", 14, 40),
        ],
    }

    today = date.today()
    created, duplicates = 0, 0
    for offset, sales in sorted(plans.items()):
        day = today - timedelta(days=offset)
        for n, (customer, items, discount, method, hh, mm) in enumerate(sales, start=1):
            lines = []
            for pid, qty in items:
                price, rate, stock = catalog[pid]
                if stock < qty:
                    print(f"SKIP day {day} sale {n}: product {pid} stock {stock} < {qty}")
                    lines = []
                    break
                lines.append((pid, Decimal(qty), price, rate))
            if not lines:
                continue
            total = compute_total(lines, discount)
            payload = {
                "items": [{"product_id": pid, "qty": int(q)} for (pid, q, _, _) in lines],
                "sale_discount": float(discount) if discount > 0 else 0,
                "occurred_at": f"{day.isoformat()}T{hh:02d}:{mm:02d}:00+00:00",
                "payments": [{"method": method, "amount": float(total)}],
                "idempotency_key": f"demo-week-{day.isoformat()}-{n}",
            }
            if customer is not None:
                payload["customer_id"] = customer
            sale = api("sales/sales", payload)
            for (pid, q, _, _) in lines:
                price, rate, stock = catalog[pid]
                catalog[pid] = (price, rate, stock - q)
            tag = "duplicate" if sale.get("duplicate") else "created"
            if sale.get("duplicate"):
                duplicates += 1
            else:
                created += 1
            print(f"{tag:9} {sale['number']}  {sale['sale_date']}  EUR {sale['total']:.2f}  ({len(lines)} line(s), {method})")

    print(f"\ndone: {created} created, {duplicates} duplicates (already present)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
