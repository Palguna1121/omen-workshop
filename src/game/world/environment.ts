import { Vector3 } from "three";

// Matahari terlihat rendah di atas laut (kiri-belakang), sedangkan cahaya
// directional sedikit lebih tinggi agar bayangan tetap terbaca di plot.
export const SUN_VISUAL = new Vector3(-0.82, 0.045, -0.57).normalize();
export const SUN_LIGHT = new Vector3(-0.72, 0.42, -0.55).normalize();

export const sky = {
  zenith: "#151d34",
  upper: "#4e526c",
  horizon: "#ab8795",
  horizonSun: "#eaaa73",
  sun: "#ffc27a",
  cloudLit: "#ebaa8c",
  cloudDark: "#2f344c",
};

export const FOG = "#917f91";
export const SEA_LEVEL = -28;

// Pusat plot yang bisa dijelajahi (rumah, garasi, halaman).
export const PLOT = { x: -4, z: 3, halfX: 17, halfZ: 12.5 };
