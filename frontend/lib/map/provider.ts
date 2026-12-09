import type { StyleSpecification } from "maplibre-gl";

/**
 * Map provider abstraction. Today: free OpenStreetMap raster tiles rendered with MapLibre.
 * To switch to Mapbox/Google later, return a different style (or adapter) here — components stay unchanged.
 */
export const OSM_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      maxzoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
    },
  },
  layers: [{ id: "osm", type: "raster", source: "osm", paint: { "raster-saturation": -0.55, "raster-contrast": -0.05 } }],
};
