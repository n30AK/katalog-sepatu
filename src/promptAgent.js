// ── ✍️ Agen Prompt: generator prompt gambar etalase dari data produk ──
// Merakit prompt terstruktur untuk AI image-edit (Gemini):
// identitas produk → aturan pertahankan produk secara eksplisit →
// kunci sudut kamera foto asli → resep adegan per gaya → komposisi
// etalase → daftar larangan. Seed mengubah variasi diksi (bukan aturan).

const SCENES = {
  "Studio Catalog": {
    scene: "seamless warm off-white studio cyclorama backdrop with a gentle vertical gradient, premium catalog look",
    lighting: "soft diffused studio lighting with a large softbox from the upper left, gentle fill light, true-to-life colors",
    shadow: "one soft natural contact shadow under the sole",
  },
  "Marketplace White": {
    scene: "pure clean white (#FFFFFF) seamless background, marketplace hero product shot",
    lighting: "bright even studio lighting, crisp clean edges, accurate colors with no color cast",
    shadow: "a very soft subtle shadow under the sole only",
  },
  "Street Editorial": {
    scene: "urban concrete surface with a softly blurred city wall backdrop, editorial magazine atmosphere",
    lighting: "warm golden-hour daylight from the side, rich contrast but product colors remain true",
    shadow: "a soft natural shadow grounding the shoe on the concrete",
  },
  "Lifestyle Action": {
    scene: "sunlit clean city pavement with a softly blurred warm street background",
    lighting: "bright vibrant daylight, fresh energetic mood, product stays sharp and true to color",
    shadow: "a soft natural shadow under the shoe",
  },
};

const STRENGTHS = {
  subtle: "Keep the scene very close to the original photograph; only tidy and clean up the background slightly. Change as little as possible.",
  studio: "COMPLETELY REPLACE the background — the original background must not remain visible anywhere. Build a brand-new studio scene from scratch around the unchanged product, with a visible floor surface, a horizon line and softly blurred environmental depth behind the product. The result must clearly look like a different photo shoot of exactly the same product.",
  cinematic: "COMPLETELY REPLACE the background and re-light the whole scene dramatically: a brand-new cinematic environment with depth, atmosphere, a visible floor/horizon and softly blurred surroundings; the original background must not remain visible anywhere. The result must clearly look like a different, high-end photo shoot of exactly the same product.",
};

const LIGHT_VARIANTS = [
  "soft and even",
  "soft and directional",
  "bright and airy",
  "warm and cinematic but color-accurate",
];

const pick = (arr, seed) => arr[Math.abs(seed * 31 + arr.length * 7) % arr.length];

export function buildImagePrompt(product = {}, opts = {}) {
  const style = opts.style || "Studio Catalog";
  const seed = Number(opts.seed) || 0;
  const sc = SCENES[style] || SCENES["Studio Catalog"];
  const identity = [product.brand, product.name].filter(Boolean).join(" ").trim() || "the shoe in the reference photo";
  const details = [
    product.colorway ? `colorway: ${product.colorway}` : "",
    product.material ? `material: ${product.material}` : "",
    product.category ? `category: ${product.category}` : "",
  ].filter(Boolean).join(", ");
  const lightMood = pick(LIGHT_VARIANTS, seed);
  const strength = STRENGTHS[opts.strength] || STRENGTHS.studio;
  return [
    `Create a NEW professional etalase (catalog) product photograph of ${identity}${details ? ` (${details})` : ""}, using the uploaded reference photo as the exact product.`,
    `PRESERVE THE PRODUCT EXACTLY: identical shape, silhouette, proportions, colors, materials, logo, printed text, stitching, sole pattern and every small detail. It must be the same physical shoe photographed again — not redrawn, not redesigned, not beautified, not recolored.`,
    `MATCH THE REFERENCE PHOTO: keep the same camera angle, shooting distance, perspective and lens feel as the uploaded photo so the product's proportions stay natural and unchanged.`,
    `TRANSFORMATION LEVEL: ${strength}`,
    `NEW SCENE (background and presentation only): ${sc.scene}.`,
    `LIGHTING: ${sc.lighting}; overall mood ${lightMood}.`,
    `COMPOSITION: square 1:1 frame, product centered and filling about 80% of the frame, fully visible with a comfortable margin, ${sc.shadow}.`,
    `QUALITY: photorealistic professional product photography, tack-sharp focus on the product, true colors, high-resolution advertising quality.`,
    `DO NOT: change the product's design, colors or proportions; add, remove or invent parts, logos or text; add extra shoes, people, props, packaging or watermarks; no illustration, cartoon or CGI look; never blur the product.`,
  ].join("\n");
}

export { SCENES as SCENE_RECIPES, STRENGTHS as PROMPT_STRENGTHS };
