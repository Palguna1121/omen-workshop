import { useReducer, type PointerEvent } from "react";
import { Icon } from "@/ui/Icon";
import type { Button, DrivePad } from "./drivePad";
import styles from "./Kart.module.css";

type Props = { drive: DrivePad; charged: boolean; hasNos: boolean };

export function TouchPad({ drive, charged, hasNos }: Props) {
  const [, repaint] = useReducer((v: number) => v + 1, 0);

  const button = (command: Button, label: string, enabled = true) => ({
    className: styles[command], "aria-label": label, "data-command": command,
    "data-held": enabled && drive.held(command) || undefined,
    disabled: !enabled,
    onPointerDown(event: PointerEvent<HTMLButtonElement>) {
      if (!enabled || event.button !== 0) return;
      event.preventDefault();
      // Capture on the group: NOS can disable mid-press. The same thumb
      // can glide back to Gas and still release normally after that.
      event.currentTarget.parentElement?.setPointerCapture(event.pointerId);
      drive.press(event.pointerId, command);
      repaint();
    },
  });
  const end = (event: PointerEvent<HTMLDivElement>) => {
    if (drive.release(event.pointerId)) repaint();
  };
  const group = {
    onPointerUp: end,
    onPointerCancel: end,
    onLostPointerCapture(event: PointerEvent<HTMLDivElement>) {
      if (event.target === event.currentTarget) end(event);
    },
    onPointerMove(event: PointerEvent<HTMLDivElement>) {
      const group = event.currentTarget;
      if (!group.hasPointerCapture(event.pointerId)) return;
      const hit = group.ownerDocument.elementFromPoint(event.clientX, event.clientY);
      const key = hit?.closest<HTMLButtonElement>("button[data-command]");
      // A small gap between buttons shouldn't interrupt the current hold.
      if (key && !key.disabled && group.contains(key) && drive.move(event.pointerId, key.dataset.command as Button)) repaint();
    },
  };

  return (
    <div className={styles.touch} role="group" aria-label="Kontrol balapan"
      onContextMenu={(event) => event.preventDefault()}>
      <div {...group} role="group" aria-label="Setir dan Pulse">
        <button type="button" {...button("pulse", "Pakai Pulse", charged)}
          onClick={(event) => { if (event.detail === 0) drive.keyboard("pulse", true); }}>
          <Icon name="crystal" size={19} /> Pulse
        </button>
        <button type="button" {...button("left", "Belok kiri")}><Icon name="arrow" size={32} /></button>
        <button type="button" {...button("right", "Belok kanan")}><Icon name="arrow" size={32} /></button>
      </div>
      <div {...group} role="group" aria-label="Pedal dan NOS">
        <button type="button" {...button("nos", "Tahan NOS", hasNos)}>
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" fill="currentColor">
            <path d="M3 2h6l5 8-5 8H3l5-8zm8 0h4l5 8-5 8h-4l5-8z"/>
          </svg> NOS
        </button>
        <button type="button" {...button("brake", "Rem")}>Rem</button>
        <button type="button" {...button("gas", "Gas")}>Gas</button>
      </div>
    </div>
  );
}
