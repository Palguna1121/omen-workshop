import { useRef } from "react";
import { DisplaySettings } from "@/ui/AppDisplay";
import { Icon } from "@/ui/Icon";
import styles from "./ArcadeDisplay.module.css";

// Keep the compact pause menu in place even on short landscape screens.
// Native dialog confines focus and restores it to the opener when dismissed.
export function ArcadeDisplay({ className, showLabel = false }: { className?: string; showLabel?: boolean }) {
  const panel = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className={className} aria-label="Pengaturan layar" title="Pengaturan layar"
        aria-haspopup="dialog" onClick={() => panel.current?.showModal()}>
        <Icon name="sliders" size={20} />{showLabel && "Pengaturan layar"}
      </button>
      <dialog ref={panel} className={styles.dialog} aria-label="Pengaturan layar"
        onKeyDown={(event) => event.stopPropagation()} onKeyUp={(event) => event.stopPropagation()}>
        <header>
          <strong>Pengaturan layar</strong>
          <button type="button" aria-label="Tutup pengaturan layar" onClick={() => panel.current?.close()}>
            <Icon name="close" size={22} />
          </button>
        </header>
        <DisplaySettings />
      </dialog>
    </>
  );
}
