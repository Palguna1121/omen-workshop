import type { PointerEvent } from "react";
import { Icon } from "@/ui/Icon";
import type { Button, DrivePad, Side } from "./drivePad";
import styles from "./Kart.module.css";

export function TouchSteering({drive,charged,hasNos}:{drive:DrivePad;charged:boolean;hasNos:boolean}){
  const zone=(side:Side)=>({
    "data-steering":side,
    "aria-label":side==="left"?"Sisi kiri layar: belok kiri":"Sisi kanan layar: belok kanan",
    onPointerDown(e:PointerEvent<HTMLButtonElement>){
      if(e.pointerType==="mouse"&&e.button!==0)return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      drive.steerDown(e.pointerId,side);
    },
    onPointerUp(e:PointerEvent<HTMLButtonElement>){drive.steerUp(e.pointerId);},
    onPointerCancel(e:PointerEvent<HTMLButtonElement>){drive.steerUp(e.pointerId,true);},
    onLostPointerCapture(e:PointerEvent<HTMLButtonElement>){drive.steerUp(e.pointerId,true);},
    onKeyDown(e:React.KeyboardEvent<HTMLButtonElement>){
      if(e.code==="Enter"||e.code==="Space"){e.preventDefault();drive.keyboard(side,true);}
    },
    onKeyUp(e:React.KeyboardEvent<HTMLButtonElement>){
      if(e.code==="Enter"||e.code==="Space"){e.preventDefault();drive.keyboard(side,false);}
    },
  });
  const action=(command:Button,label:string)=>({
    "aria-label":label,"data-command":command,
    onPointerDown(e:PointerEvent<HTMLButtonElement>){
      if((e.pointerType==="mouse"&&e.button!==0)||e.currentTarget.getAttribute("aria-disabled")==="true")return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      drive.press(e.pointerId,command);
    },
    onPointerUp(e:PointerEvent<HTMLButtonElement>){drive.release(e.pointerId);},
    onPointerCancel(e:PointerEvent<HTMLButtonElement>){drive.release(e.pointerId);},
    onLostPointerCapture(e:PointerEvent<HTMLButtonElement>){drive.release(e.pointerId);},
    onKeyDown(e:React.KeyboardEvent<HTMLButtonElement>){
      if(e.code==="Enter"||e.code==="Space"){e.preventDefault();if(!e.repeat)drive.keyboard(command,true);}
    },
    onKeyUp(e:React.KeyboardEvent<HTMLButtonElement>){
      if(e.code==="Enter"||e.code==="Space"){e.preventDefault();drive.keyboard(command,false);}
    },
  });
  return <>
    <div className={styles.steerOverlay} role="group" aria-label="Tap kiri atau kanan untuk setir"
      onContextMenu={e=>e.preventDefault()}>
      <button type="button" className={styles.steerRegion} {...zone("left")}><span aria-hidden="true">‹</span></button>
      <button type="button" className={styles.steerRegion} {...zone("right")}><span aria-hidden="true">›</span></button>
    </div>
    <div className={styles.autoActions} role="group" aria-label="Aksi balapan sentuh"
      onContextMenu={e=>e.preventDefault()}>
      <button type="button" aria-disabled={!charged} {...action("pulse","Pakai Pulse")}><Icon name="crystal" size={20} /> Pulse</button>
      <button type="button" {...action("brake","Tahan rem")}>Rem</button>
      <button type="button" aria-disabled={!hasNos} {...action("nos","Tahan NOS")}>» NOS</button>
    </div>
  </>;
}
