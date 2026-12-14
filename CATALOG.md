# Visual Product Catalog — Reference Image Analysis

## Source asset

- **Original image (preserved, untouched):** `public/products.png` — 1254×1254 px,
  8-bit RGB PNG, a 4×4 grid of 16 tool photos on a light-gray background.
- **Supplied metadata:** `public/products.json` — row/column labels, example
  prices (explicitly marked `prices_are_examples: true`) and descriptions for
  every grid cell. This metadata is the identification source of record.

## Identification method & limitation

The 16 tools were identified from the grid positions using the supplied
`products.json` metadata (row/column → name/price/description). Note: during
this session the coding model could not visually render the PNG, so the
identification relies on the provided metadata rather than an independent
visual pass. No brands, models, technical specifications or barcodes are
identifiable from the image, and none were invented.

## Extraction

Individual crops **were** extracted successfully:

- Tool: `scripts/extract_tools.py` (pure Python stdlib PNG decoder — no
  external image libraries were available in this environment).
- Grid detected automatically from background separator lines; cuts at
  x/y = 313, 626, 940 px.
- Output: `public/products/tool-01.png` … `public/products/tool-16.png`
  (each ≈313×313 px, valid PNGs), plus `public/products/manifest.json`
  with the machine-readable cell→file mapping.
- The original `public/products.png` is kept as the reference asset.

## Image → product mapping

| Cell (row, col) | File | SKU | Product name | Category |
|---|---|---|---|---|
| 1,1 | `public/products/tool-01.png` | IMG-001 | Claw hammer | Tools |
| 1,2 | `public/products/tool-02.png` | IMG-002 | Cordless drill | Tools |
| 1,3 | `public/products/tool-03.png` | IMG-003 | Adjustable wrench | Tools |
| 1,4 | `public/products/tool-04.png` | IMG-004 | Screwdriver | Tools |
| 2,1 | `public/products/tool-05.png` | IMG-005 | Tape measure | Tools |
| 2,2 | `public/products/tool-06.png` | IMG-006 | Pliers | Tools |
| 2,3 | `public/products/tool-07.png` | IMG-007 | Screws (assorted) | Fasteners |
| 2,4 | `public/products/tool-08.png` | IMG-008 | Box of nails | Fasteners |
| 3,1 | `public/products/tool-09.png` | IMG-009 | Paint roller | Paint & Coatings |
| 3,2 | `public/products/tool-10.png` | IMG-010 | Paintbrush | Paint & Coatings |
| 3,3 | `public/products/tool-11.png` | IMG-011 | Circular saw blade | Tools |
| 3,4 | `public/products/tool-12.png` | IMG-012 | Spirit level | Tools |
| 4,1 | `public/products/tool-13.png` | IMG-013 | Padlock | General Hardware |
| 4,2 | `public/products/tool-14.png` | IMG-014 | Work gloves | General Hardware |
| 4,3 | `public/products/tool-15.png` | IMG-015 | Door hinge | General Hardware |
| 4,4 | `public/products/tool-16.png` | IMG-016 | Duct tape | General Hardware |

## Purpose of each tool

1. **Claw hammer** — driving nails; claw end for pulling them out.
2. **Cordless drill** — drilling holes and screwdriving without mains power.
3. **Adjustable wrench** — gripping nuts/bolts of varying sizes.
4. **Screwdriver** — driving screws by hand.
5. **Tape measure** — quick linear measurements for cutting and fitting.
6. **Pliers** — holding, bending and cutting wire.
7. **Screws (assorted)** — general fixing and assembly.
8. **Box of nails** — fastening wood and trim.
9. **Paint roller** — fast, even coverage on large wall/ceiling areas.
10. **Paintbrush** — paint trim, edges and detail work.
11. **Circular saw blade** — cutting wood/man-made boards on a saw.
12. **Spirit level** — checking horizontal/vertical alignment.
13. **Padlock** — securing gates, lockers and storage.
14. **Work gloves** — hand protection when handling tools/materials.
15. **Door hinge** — hanging or replacing doors.
16. **Duct tape** — temporary repairs, bundling and sealing.

## Ambiguous / unidentifiable items (not invented)

- **Cordless drill (IMG-002):** brand, model, battery voltage and chuck size
  unknown; may be a drill/driver combo.
- **Pliers (IMG-006):** exact type (combination / slip-joint / long-nose)
  cannot be confirmed from the image.
- **Screws (IMG-007):** sizes, head types and pack quantity unknown; treated
  as an assortment.
- **Circular saw blade (IMG-011):** diameter, tooth count and target material
  unknown.
- **Padlock (IMG-013):** body size, shackle length and keying unknown.
- **Duct tape (IMG-016):** width and length unknown.
- All items: **brand, model, barcode and technical specs are not identifiable**
  from the image and are left blank/unknown in the catalog.

## Sample data policy

Prices come from the supplied metadata and are marked as examples. Purchase
costs (~60% of price), stock quantities and reorder levels are clearly marked
**sample data** (`sampleData: true` on each catalog product, amber notice on
the product detail page). No real prices or stock figures are claimed.

## Catalog integration

- `src/lib/toolCatalog.ts` — the 16 structured catalog products (name, image,
  category, description, SKU, unknown brand, unit, sample price/cost/stock)
  plus per-product identification notes.
- `src/lib/mockData.ts` — catalog products are prepended so they are the
  **first products displayed** in Products, POS and Inventory.
- Product tables/cards/detail pages render the extracted photos and flag
  sample data.