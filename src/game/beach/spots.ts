// Shared coordinates and labels for beaches, gear and fishing scene.
// All stations face the open sea (-Z); Y=0.038 is the dry deck height.
export const spots = {
  pier: { name: "Dermaga Bara", x: 0, z: -8.8, reach: 1.55, halfWidth: 1, end: -9.5 },
  cove: { name: "Teluk Bulan", x: -7.23, z: -6.55, reach: 1.1, halfWidth: 0.56, end: -7.08 },
  reef: { name: "Karang Timur", x: 6.65, z: -5.65, reach: 1.1, halfWidth: 0.83, end: -6.19 },
} as const;
export type SpotId = keyof typeof spots;
export const spotIds = Object.keys(spots) as SpotId[];

export type FishingLocation = SpotId | "offshore" | "bluewater";
export function isBoatFishingSpot(id?: FishingLocation) {
  return id === "offshore" || id === "bluewater";
}
export const fishingName = (id: FishingLocation) => id === "bluewater" ? "Laut Lepas" : id === "offshore" ? "Lepas Pantai" : spots[id].name;
