/**
 * 3D models of the shop's stands (GLB, made in Blender from the owner's
 * "Vaš dizajn ovdje" photos and Temu's sizes; source script in the owner's
 * `Desktop/Temu narudzba/3d/stalci.py`). The files live in the repo under
 * `public/models/stalci/`, so the mapping lives in code next to them: a
 * product without an entry simply has no 3D slide.
 */
export type StandModel = {
  /** GLB, in metres, Y up. */
  src: string;
  /** Square still of the same model, shown until the GLB has loaded and as the thumbnail. */
  poster: string;
};

const MODEL_BY_PRODUCT: Record<string, string> = {
  "c637818b-fb60-4344-a812-2e2262befc71": "zlatni-akrilni",
  "c34286e1-50f7-4447-b3e3-78b01583bd74": "akrilni-crna-baza",
  "eebeee83-f3c0-491c-ad36-3e96d24ad6d5": "drveni-polukruzni",
  "2c70b102-3730-4dfa-baea-4cadf1da7af8": "drvena-stipaljka",
  "7c7c0990-2d25-4358-8a45-f373d0ea67b6": "mali-zlatni-prsten",
};

export function standModelFor(productId: string): StandModel | null {
  const slug = MODEL_BY_PRODUCT[productId];
  if (!slug) return null;
  return { src: `/models/stalci/${slug}.glb`, poster: `/models/stalci/${slug}-poster.webp` };
}
