// Photos from the Stitch design, compressed to WebP (originals in design-reference/).
import cabbage from "../assets/stitch/cabbage.webp";
import farmTerraces from "../assets/stitch/farm-terraces.webp";
import fieldHome from "../assets/stitch/field-home.webp";
import soilCloseup from "../assets/stitch/soil-closeup.webp";
import soilMoist from "../assets/stitch/soil-moist.webp";

export const PHOTOS = { cabbage, farmTerraces, fieldHome, soilCloseup, soilMoist };

// Picture for a plot that has no soil photo yet. It alternates so two plots without photos do not look identical.
export function plotStandIn(index = 0) {
  return index % 2 === 0 ? farmTerraces : fieldHome;
}

// Hero picture for a recommended crop: cabbage and tomato have their own field photo, the rest use the terraces.
export function cropHero(cropKey) {
  if (cropKey === "kubis") return cabbage;
  if (cropKey === "tomat") return fieldHome;
  return farmTerraces;
}
