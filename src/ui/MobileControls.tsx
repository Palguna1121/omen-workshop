import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { requestJump, runtime } from "@/game/runtime";
import { useSettings } from "@/store/settingsStore";
import { useGameStore } from "@/store/gameStore";
import { interact } from "@/game/interaction/actions";
import { bike, useBike } from "@/game/player/bike";
import { lookWorkshop } from "@/game/camera/lookInput";
import { spots } from "@/game/config";
import { Icon } from "./Icon";

export function MobileControls() {
  const riding = useBike();
  const brakeId = useRef<number | null>(null);
  const moveId = useRef<number | null>(null);
  const camera = useRef<{id:number; x:number; y:number}|null>(null);
  const thumb = useRef<HTMLSpanElement>(null);
  const [running, setRunning] = useState(false);
  const hud = useSettings(s => s.mobileHud);
  const nearest = useGameStore(s => s.nearest);
  const seated = useGameStore(s => s.seated);
  const spot = spots.find(entry => entry.id === nearest);

  const resetMove = () => {
    moveId.current = null;
    runtime.mobile.x = runtime.mobile.y = 0;
    thumb.current?.style.setProperty("transform","translate(0,0)");
  };
  const updateMove = (event: PointerEvent<HTMLDivElement>) => {
    if (moveId.current !== event.pointerId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.x - rect.width / 2, y = event.clientY - rect.y - rect.height / 2;
    const range = rect.width * .33, distance = Math.hypot(x,y);
    const magnitude = Math.max(0,Math.min(1,(distance/range - .13) / .87));
    const scale = distance > 0 ? magnitude/distance : 0;
    runtime.mobile.x = x*scale;
    runtime.mobile.y = y*scale;
    const draw = distance ? Math.min(1,range/distance) : 0;
    thumb.current?.style.setProperty("transform",`translate(${x*draw}px,${y*draw}px)`);
  };
  const finishMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerId === moveId.current) resetMove();
  };
  const finishLook = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerId === camera.current?.id) camera.current = null;
  };
  const finishBrake = (event: PointerEvent<HTMLButtonElement>) => {
    if (brakeId.current !== event.pointerId) return;
    brakeId.current = null;
    bike.brake = false;
  };
  useEffect(() => {
    const clear = () => {
      resetMove();
      camera.current = null;
      brakeId.current = null;
      bike.brake = false;
      runtime.mobile.sprint = false;
      setRunning(false);
    };
    window.addEventListener("blur",clear);
    document.addEventListener("visibilitychange",clear);
    return () => {
      window.removeEventListener("blur",clear);
      document.removeEventListener("visibilitychange",clear);
      resetMove();
      camera.current = null;
      brakeId.current = null;
      bike.brake = false;
      runtime.mobile.sprint = false;
    };
  },[]);

  const style = {
    "--hud-size": hud.size,
    "--hud-opacity": hud.opacity,
    "--hud-move-lift": `${hud.moveLift}px`,
    "--hud-action-lift": `${hud.actionLift}px`,
  } as CSSProperties;
  return <div className="mobile-controls" data-stick-side={hud.hand} style={style} aria-label="Kontrol sentuh Workshop">
    <div className="mobile-move-bank">
      <button type="button" className="touch-run" data-workshop-run="" aria-pressed={running} onClick={() => {
        runtime.mobile.sprint = !running; setRunning(!running);
      }}>{riding ? "Gas cepat" : "Lari"}</button>
      <div className="joystick" data-workshop-move="" role="group" aria-label="Joystick gerak"
        onPointerDown={(event) => {
          if (moveId.current !== null || event.button !== 0) return;
          moveId.current = event.pointerId;
          event.currentTarget.setPointerCapture(event.pointerId);
          updateMove(event);
        }}
        onPointerMove={updateMove} onPointerUp={finishMove} onPointerCancel={finishMove} onLostPointerCapture={finishMove}>
        <span ref={thumb} />
      </div>
      <span className="mobile-stick-label" aria-hidden="true">{riding ? "Gas / setir" : "Gerak"}</span>
    </div>
    <div className="mobile-action-bank">
      {(spot || seated || riding) && <span className="mobile-action-caption" aria-hidden="true">
        {riding ? "Motor neon" : seated ? "Sedang duduk" : spot?.object}
      </span>}
      <div className="mobile-action-row">
        <button type="button" className="touch-interact" data-workshop-action="" disabled={!nearest && !seated && !riding}
          aria-label={riding ? "Turun dari motor" : seated ? "Berdiri" : spot ? spot.verb + " · " + spot.object : "Aksi"}
          onClick={() => interact(riding ? null : nearest)}>{riding ? "Turun" : seated ? "Berdiri" : spot?.id === "bike" ? "Naik" : "Aksi"}{!riding && spot && <Icon name={spot.icon} size={15}/>}</button>
        {riding ? <button type="button" className="touch-jump" data-workshop-brake="" aria-label="Rem motor"
          onPointerDown={(event) => {
            if (brakeId.current !== null || event.button !== 0) return;
            brakeId.current = event.pointerId;
            bike.brake = true;
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerUp={finishBrake} onPointerCancel={finishBrake} onLostPointerCapture={finishBrake}
          onClick={(event) => { if (event.detail === 0) requestJump(); }}>Rem</button> :
          <button type="button" className="touch-jump" data-workshop-jump="" onClick={requestJump}>Lompat <span aria-hidden="true">↑</span></button>}
      </div>
      <div className="touch-look" data-workshop-look="" role="group" aria-label="Geser untuk menoleh"
        onPointerDown={(event) => {
          if (camera.current || event.button !== 0) return;
          camera.current = {id:event.pointerId,x:event.clientX,y:event.clientY};
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          const from = camera.current;
          if (event.pointerId !== from?.id) return;
          lookWorkshop(event.clientX-from.x,event.clientY-from.y,.0064);
          from.x=event.clientX; from.y=event.clientY;
        }}
        onPointerUp={finishLook} onPointerCancel={finishLook} onLostPointerCapture={finishLook}>
        <span aria-hidden="true">↕</span> Geser kamera
      </div>
    </div>
  </div>;
}
