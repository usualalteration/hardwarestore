// Visual product catalog notes derived from the user-supplied reference
// image `public/products.png` (4x4 grid of 16 tool photos).
//
// The live catalog is seeded into PostgreSQL by the setup action from the
// same metadata; the per-product "identification notes" below surface the
// fields that could NOT be identified from the image, so staff know which
// attributes are still placeholders.

export interface CatalogNote {
  /** Fields that could not be identified from the image. */
  ambiguous?: string[];
}

interface CatalogSeed {
  index: number;
  name: string;
  description: string;
  /** Example price from the supplied image metadata (EUR). */
  price: number;
  /** Sample purchase cost (~60% of the example price), clearly marked. */
  cost: number;
  /** Sample stock quantity. */
  stock: number;
  /** Points that are ambiguous or not identifiable from the image. */
  ambiguous: string[];
}

const seeds: CatalogSeed[] = [
  { index: 1, name: "Claw hammer", description: "Steel claw hammer with a non-slip grip for driving and removing nails.", price: 14.9, cost: 8.94, stock: 24, ambiguous: ["Head weight and handle material are not identifiable from the image."] },
  { index: 2, name: "Cordless drill", description: "Compact cordless drill for everyday drilling and screwdriving jobs.", price: 69.9, cost: 41.94, stock: 9, ambiguous: ["Brand, model, battery voltage and chuck size are not identifiable; it may be a drill/driver combo."] },
  { index: 3, name: "Adjustable wrench", description: "Steel wrench with an adjustable jaw for gripping nuts and bolts of different sizes.", price: 12.9, cost: 7.74, stock: 18, ambiguous: ["Jaw opening size is not identifiable from the image."] },
  { index: 4, name: "Screwdriver", description: "Hand screwdriver with a comfortable red handle for household repairs.", price: 5.9, cost: 3.54, stock: 40, ambiguous: ["Tip type (Phillips/flat) and blade length are not identifiable."] },
  { index: 5, name: "Tape measure", description: "Retractable tape measure in a durable case for quick, accurate measurements.", price: 8.9, cost: 5.34, stock: 32, ambiguous: ["Tape length (e.g. 3m/5m/7.5m) is not identifiable from the image."] },
  { index: 6, name: "Pliers", description: "All-purpose pliers with cushioned grips for holding, bending and cutting wire.", price: 11.9, cost: 7.14, stock: 21, ambiguous: ["Exact type (combination, slip-joint or long-nose) cannot be confirmed from the image."] },
  { index: 7, name: "Screws (assorted)", description: "Assorted metal screws for general fixing and assembly projects.", price: 4.9, cost: 2.94, stock: 55, ambiguous: ["Screw sizes, quantities and head types are not identifiable; treated as an assortment."] },
  { index: 8, name: "Box of nails", description: "Convenient box of metal nails for woodworking and general repairs.", price: 6.9, cost: 4.14, stock: 30, ambiguous: ["Nail lengths, gauge and box quantity are not identifiable from the image."] },
  { index: 9, name: "Paint roller", description: "Paint roller with a soft sleeve for smooth coverage on walls and ceilings.", price: 9.9, cost: 5.94, stock: 26, ambiguous: ["Sleeve width and pile length are not identifiable from the image."] },
  { index: 10, name: "Paintbrush", description: "Wooden-handled paintbrush for trim, edges and small painting jobs.", price: 7.9, cost: 4.74, stock: 28, ambiguous: ["Brush width and bristle material are not identifiable from the image."] },
  { index: 11, name: "Circular saw blade", description: "Toothed circular saw blade for making clean cuts in suitable materials.", price: 19.9, cost: 11.94, stock: 14, ambiguous: ["Blade diameter, tooth count and intended material are not identifiable from the image."] },
  { index: 12, name: "Spirit level", description: "Lightweight spirit level with easy-to-read vials for horizontal and vertical alignment.", price: 13.9, cost: 8.34, stock: 16, ambiguous: ["Level length is not identifiable from the image."] },
  { index: 13, name: "Padlock", description: "Metal padlock for securing lockers, gates and storage boxes.", price: 10.9, cost: 6.54, stock: 22, ambiguous: ["Body size, shackle length and keying are not identifiable from the image."] },
  { index: 14, name: "Work gloves", description: "Protective work gloves with reinforced palms for handling tools and materials.", price: 8.9, cost: 5.34, stock: 35, ambiguous: ["Material, coating and size range are not identifiable from the image."] },
  { index: 15, name: "Door hinge", description: "Metal door hinge with pre-drilled mounting holes for installation or replacement.", price: 5.9, cost: 3.54, stock: 44, ambiguous: ["Hinge dimensions, finish and load rating are not identifiable from the image."] },
  { index: 16, name: "Duct tape", description: "Versatile gray duct tape for temporary repairs, bundling and sealing.", price: 6.9, cost: 4.14, stock: 38, ambiguous: ["Tape width and length are not identifiable from the image."] },
];

/** Per-product identification notes (ambiguities and unknown fields). */
export const catalogNotes: Record<string, CatalogNote> = Object.fromEntries(
  seeds.map((s) => [`IMG-${String(s.index).padStart(3, "0")}`, { ambiguous: s.ambiguous }]),
);
