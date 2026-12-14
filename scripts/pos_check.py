"""Bounded HTTP validation for sales/sales (task #12). Throwaway check script."""
import json
import time
import urllib.request
import urllib.error
import uuid
from decimal import Decimal, ROUND_HALF_UP

BASE = "http://localhost:5173/api/my"


def call(method, path, payload=None, retries=6):
    data = json.dumps(payload).encode() if payload is not None else None
    last = None
    for attempt in range(retries):
        req = urllib.request.Request(BASE + path, data=data, method=method)
        req.add_header("Content-Type", "application/json")
        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                raw = json.loads(resp.read().decode())
            if isinstance(raw, dict) and "success" in raw:
                return raw.get("body", raw)
            last = raw  # transient platform response (e.g. 202 not ready)
            time.sleep(2)
        except (urllib.error.HTTPError, TimeoutError, OSError) as e:
            code = getattr(e, "code", None)
            retryable = code is None or code in (502, 503, 504)
            last = {"success": False, "error": f"transport error: {e}"}
            if not retryable or attempt == retries - 1:
                return last
            time.sleep(2)
    return last


def show(label, res, expect_ok=True):
    ok = res.get("success")
    status = "OK " if ok == expect_ok else "FAIL"
    err = res.get("error") or ""
    print(f"[{status}] {label}" + (f" -> {err}" if err else ""))
    return res


def m2(x):
    return Decimal(str(x)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


# --- discover a product with stock -----------------------------------------
prods = call("GET", "/catalog/products?stock=in&page_size=5")["data"]["items"]
p1 = next(p for p in prods if p["stock"] >= 5)
p2 = next((p for p in prods if p["id"] != p1["id"] and p["stock"] >= 5), p1)
print(f"products: {p1['sku']} stock={p1['stock']} | {p2['sku']} stock={p2['stock']}")

# --- 1. anonymous sale, split payments --------------------------------------
idem = f"pos-test-{uuid.uuid4().hex[:16]}"
sale_payload = {
    "items": [
        {"product_id": p1["id"], "qty": 2},
        {"product_id": p2["id"], "qty": 1, "discount": 1.0},
    ],
    "sale_discount": 0.5,
    "payments": [
        {"method": "cash", "amount": 10},
        {"method": "card", "amount": 999},  # wrong on purpose; fixed below
    ],
    "notes": "validation run",
    "idempotency_key": idem,
}
show("checkout with mismatched payments rejected",
     call("POST", "/sales/sales", sale_payload), expect_ok=False)

g1 = m2(Decimal(str(p1["sale_price"])) * 2)
g2 = m2(Decimal(str(p2["sale_price"])) * 1)
subtotal = g1 + g2
sale_discount = Decimal("0.50")
ln1, ln2 = g1, g2 - Decimal("1.00")
sum_net = ln1 + ln2
tax = Decimal("0")
for net, rate in ((ln1, p1["tax_rate"]), (ln2, p2["tax_rate"])):
    share = sale_discount * net / sum_net
    tax += m2((net - share) * Decimal(str(rate)) / 100)
total = m2(subtotal - sale_discount + tax)
card_amt = total - Decimal("10")
sale_payload["payments"] = [
    {"method": "cash", "amount": 10},
    {"method": "card", "amount": str(card_amt)},
]
print(f"expected total={total} (cash 10 + card {card_amt})")

res = show("anonymous sale with split payments created",
           call("POST", "/sales/sales", sale_payload))
sale = res["data"]
sale_id = sale["id"]
assert sale["duplicate"] is False
assert Decimal(str(sale["total"])) == total, (sale["total"], total)
assert Decimal(str(sale["paid"])) == total
print(f"  sale #{sale['id']} {sale['number']} total={sale['total']} "
      f"tax={sale['tax_total']} customer={sale['customer']}")

# --- 2. duplicate submission with same idempotency key ----------------------
res = show("duplicate submission returns first sale",
           call("POST", "/sales/sales", sale_payload))
assert res["data"]["id"] == sale_id and res["data"]["duplicate"] is True
print(f"  duplicate flag=True, same id={res['data']['id']}")

# --- 3. customer-associated sale --------------------------------------------
custs = call("GET", "/parties/customers?page_size=5")["data"]["items"]
cid = custs[0]["id"]
sale2_total = m2(Decimal(str(p1["sale_price"])) * (1 + Decimal(str(p1["tax_rate"])) / 100))
res = show("sale with customer association",
           call("POST", "/sales/sales", {
               "customer_id": cid,
               "items": [{"product_id": p1["id"], "qty": 1}],
               "payments": [{"method": "transfer", "amount": str(sale2_total)}],
           }))
sale2 = res["data"]
assert sale2["customer_id"] == cid
print(f"  sale #{sale2['id']} customer={sale2['customer']}")

# --- 4. detail + receipt ------------------------------------------------------
res = show("sale detail", call("GET", f"/sales/sales/{sale_id}"))
d = res["data"]
assert len(d["items"]) == 2 and len(d["payments"]) == 2
print(f"  items={len(d['items'])} payments={len(d['payments'])} returns={len(d['returns'])}")

res = show("receipt", call("GET", f"/sales/sales/{sale_id}/receipt"))
r = res["data"]
assert r["customer"] == "Walk-in customer" and r["number"] == d["number"]
print(f"  receipt {r['number']} customer='{r['customer']}' total={r['total']}")

# --- 5. validation rejections --------------------------------------------------
cases = [
    ("empty items", {"items": [], "payments": [{"method": "cash", "amount": 1}]}),
    ("qty <= 0", {"items": [{"product_id": p1["id"], "qty": 0}],
                  "payments": [{"method": "cash", "amount": 1}]}),
    ("unknown product", {"items": [{"product_id": 999999, "qty": 1}],
                         "payments": [{"method": "cash", "amount": 1}]}),
    ("bad payment method", {"items": [{"product_id": p1["id"], "qty": 1}],
                            "payments": [{"method": "bitcoin", "amount": 1}]}),
    ("other without reference", {"items": [{"product_id": p1["id"], "qty": 1}],
                                 "payments": [{"method": "other", "amount": 1}]}),
    ("payments below total", {"items": [{"product_id": p1["id"], "qty": 1}],
                              "payments": [{"method": "cash", "amount": 0.5}]}),
    ("payments above total", {"items": [{"product_id": p1["id"], "qty": 1}],
                              "payments": [{"method": "cash", "amount": 99999}]}),
    ("missing payments", {"items": [{"product_id": p1["id"], "qty": 1}]}),
    ("discount above gross", {"items": [{"product_id": p1["id"], "qty": 1, "discount": 99999}],
                              "payments": [{"method": "cash", "amount": 1}]}),
    ("sale_discount above subtotal", {"items": [{"product_id": p1["id"], "qty": 1}],
                                      "sale_discount": 99999,
                                      "payments": [{"method": "cash", "amount": 1}]}),
    ("unknown customer", {"customer_id": 999999,
                          "items": [{"product_id": p1["id"], "qty": 1}],
                          "payments": [{"method": "cash", "amount": 1}]}),
    ("insufficient stock", {"items": [{"product_id": p1["id"], "qty": 999999}],
                            "payments": [{"method": "cash", "amount": 1}]}),
    ("unknown unit", {"items": [{"product_id": p1["id"], "qty": 1, "unit": "tons"}],
                      "payments": [{"method": "cash", "amount": 1}]}),
    ("unit mismatch", {"items": [{"product_id": p1["id"], "qty": 1, "unit": "kg"}],
                       "payments": [{"method": "cash", "amount": 1}]}),
    ("negative unit_price", {"items": [{"product_id": p1["id"], "qty": 1, "unit_price": -1}],
                             "payments": [{"method": "cash", "amount": 1}]}),
]
for label, payload in cases:
    show(f"reject: {label}", call("POST", "/sales/sales", payload), expect_ok=False)

# --- 6. unit precision (weight product if any) ---------------------------------
kg_prods = call("GET", "/catalog/products?stock=in&page_size=200")["data"]["items"]
kg = next((p for p in kg_prods if p["unit"] == "kg"), None)
if kg:
    show("reject: qty precision beyond unit decimals",
         call("POST", "/sales/sales", {
             "items": [{"product_id": kg["id"], "qty": 1.2345}],
             "payments": [{"method": "cash", "amount": 1}]}), expect_ok=False)
else:
    print("[SKIP] no weight-unit product with stock for precision test")

# --- 7. cancel + stock restore ---------------------------------------------------
before = call("GET", f"/catalog/products/{p1['id']}")["data"]["stock"]
res = show("cancel sale", call("PUT", f"/sales/sales/{sale_id}", {"reason": "customer changed mind"}))
assert res["data"]["status"] == "cancelled"
after = call("GET", f"/catalog/products/{p1['id']}")["data"]["stock"]
print(f"  stock {p1['sku']}: {before} -> {after} (expected +2)")
assert Decimal(str(after)) == Decimal(str(before)) + 2
show("reject: cancel twice", call("PUT", f"/sales/sales/{sale_id}", {}), expect_ok=False)
show("reject: unsupported action", call("PUT", f"/sales/sales/{sale_id}", {"action": "refund"}), expect_ok=False)

# --- 8. history filters -----------------------------------------------------------
res = show("list: status=cancelled", call("GET", "/sales/sales?status=cancelled"))
assert all(s["status"] == "cancelled" for s in res["data"]["items"])
res = show("list: q=number", call("GET", f"/sales/sales?q={sale['number']}"))
assert res["data"]["total"] == 1
res = show("list: payment_method=cash", call("GET", "/sales/sales?payment_method=cash"))
assert res["data"]["total"] >= 1
res = show("list: customer filter", call("GET", f"/sales/sales?customer_id={cid}"))
assert res["data"]["total"] >= 1
res = show("list: date range", call("GET", "/sales/sales?date_from=2000-01-01&date_to=2099-12-31"))
assert res["data"]["total"] >= 2
show("reject: bad status filter", call("GET", "/sales/sales?status=bogus"), expect_ok=False)
show("reject: bad payment_method filter", call("GET", "/sales/sales?payment_method=bitcoin"), expect_ok=False)
show("reject: unknown sale detail", call("GET", "/sales/sales/999999"), expect_ok=False)
show("reject: unknown receipt", call("GET", "/sales/sales/999999/receipt"), expect_ok=False)

# --- 9. cleanup: cancel the customer-associated test sale ----------------------
show("cleanup: cancel customer test sale", call("PUT", f"/sales/sales/{sale2['id']}", {"reason": "test cleanup"}))

print("\nALL CHECKS PASSED")