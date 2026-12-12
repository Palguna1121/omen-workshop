import { useSettings } from "@/store/settingsStore";
import { runtime } from "../runtime";

export function lookWorkshop(dx: number, dy: number, scale = .005) {
  const { sensitivity, invertY } = useSettings.getState().controls;
  runtime.yaw -= dx * scale * sensitivity;
  runtime.pitch = Math.max(-.08, Math.min(.75, runtime.pitch + dy * scale * .8 * sensitivity * (invertY ? -1 : 1)));
}
