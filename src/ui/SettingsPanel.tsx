import { useState, type CSSProperties } from "react";
import { useGameStore } from "@/store/gameStore";
import { defaultMobileHud, useSettings, type Preset } from "@/store/settingsStore";
import { crystals } from "@/game/config";
import { enableAudioFromGesture, muteAudio } from "@/game/audio/AudioHelper";
import { sfx } from "@/game/audio/sound";
import { Segmented, Slider, Switch } from "./Controls";
import { Dialog } from "./Dialog";
import { Icon } from "./Icon";
import { DisplaySettings } from "./AppDisplay";

const tabs = [
  { id: "display", label: "Layar" },
  { id: "graphics", label: "Grafis" },
  { id: "audio", label: "Suara" },
  { id: "controls", label: "Kontrol" },
  { id: "hud", label: "HUD HP" },
  { id: "crystals", label: "Kristal" },
] as const;
type Tab = (typeof tabs)[number]["id"];

const percent = (value: number) => `${Math.round(value * 100)}%`;

function GraphicsTab() {
  const g = useSettings((s) => s.graphics);
  const { applyPreset, setGraphics } = useSettings.getState();
  return (
    <div className="settings-group">
      <Segmented<Preset>
        label="Preset kualitas"
        value={g.preset}
        options={[
          { value: "low", label: "Ringan" },
          { value: "medium", label: "Standar" },
          { value: "high", label: "Tinggi" },
        ]}
        onChange={(preset) => applyPreset(preset)}
      />
      <p className="settings-note">Preset Tinggi memuat detail permukaan 4K di desktop yang mendukung. Di HP, tekstur lebih kecil agar tidak memenuhi memori.</p>
      <p className="settings-note render-software-note"><strong>Browser merender 3D lewat CPU.</strong> Preset Ringan memakai jalur yang lebih hemat. Jika masih tersendat, akselerasi grafis browser bisa membantu.</p>
      {g.preset === "custom" && <p className="settings-note">Kustom: ada opsi yang diubah manual. Pilih preset untuk mengembalikan.</p>}
      <Slider
        label="Batas resolusi render"
        value={g.resolution}
        min={0.5}
        max={1}
        step={0.05}
        format={percent}
        onChange={(resolution) => setGraphics({ resolution })}
      />
      <Switch label="Prioritaskan tekstur 4K" hint="Khusus desktop. Berguna jika browser menyamarkan kemampuan GPU. Tidak berlaku di Ringan." checked={g.prefer4k} onChange={(prefer4k) => setGraphics({ prefer4k })} />
      <Switch label="Resolusi adaptif" hint="Turunkan resolusi saat tersendat, lalu pulihkan hingga batas di atas." checked={g.adaptive} onChange={(adaptive) => setGraphics({ adaptive })} />
      <Switch label="Bloom" hint="Cahaya lentera & neon berpendar" checked={g.bloom} onChange={(bloom) => setGraphics({ bloom })} />
      <Switch label="Bayangan matahari" checked={g.shadows} onChange={(shadows) => setGraphics({ shadows })} />
      <Switch label="Ambient occlusion" hint="Bayangan kontak; paling berat" checked={g.ao} onChange={(ao) => setGraphics({ ao })} />
      <Switch label="Partikel & debu" checked={g.particles} onChange={(particles) => setGraphics({ particles })} />
      <Switch label="Lampu tambahan" hint="Lentera kecil & lampu dekor" checked={g.extraLights} onChange={(extraLights) => setGraphics({ extraLights })} />
      <Switch label="Tampilkan FPS" checked={g.showFps} onChange={(showFps) => setGraphics({ showFps })} />
    </div>
  );
}

function AudioTab() {
  const audio = useSettings((s) => s.audio);
  const enabled = useGameStore((s) => s.audioEnabled);
  const { setAudio } = useSettings.getState();
  return (
    <div className="settings-group">
      <Switch
        label="Suara"
        hint="Ambient, langkah, radio, efek"
        checked={enabled}
        onChange={(on) => void (on ? enableAudioFromGesture() : muteAudio())}
      />
      <Slider label="Volume utama" value={audio.master} min={0} max={1} step={0.05} format={percent} onChange={(master) => setAudio({ master })} />
      <Slider label="Ambient senja" value={audio.ambient} min={0} max={1} step={0.05} format={percent} onChange={(ambient) => setAudio({ ambient })} />
      <Slider label="Musik & radio" value={audio.music} min={0} max={1} step={0.05} format={percent} onChange={(music) => setAudio({ music })} />
      <Slider label="Efek" value={audio.effects} min={0} max={1} step={0.05} format={percent} onChange={(effects) => setAudio({ effects })} />
      <div className="setting-row">
        <span className="setting-label">Uji suara</span>
        <button type="button" className="pill-button" onClick={() => sfx("crystal")} disabled={!enabled}>
          Mainkan bunyi kristal
        </button>
      </div>
    </div>
  );
}

const bindings = [
  ["W A S D", "Jalan / berkendara"],
  ["Shift", "Lari / gas cepat"],
  ["Space", "Lompat / rem motor"],
  ["E", "Aksi / berdiri / naik-turun motor"],
  ["M atau Alt", "Kunci / lepas kursor"],
  ["Tab", "Peta Workshop"],
  ["G", "Arcade Senja"],
  ["Esc", "Pengaturan"],
] as const;

function ControlsTab() {
  const controls = useSettings((s) => s.controls);
  const reduced = useGameStore((s) => s.reducedMotion);
  const { setControls } = useSettings.getState();
  return (
    <div className="settings-group">
      <Slider
        label="Sensitivitas kamera"
        value={controls.sensitivity}
        min={0.3}
        max={2.5}
        step={0.1}
        format={(v) => `${v.toFixed(1)}×`}
        onChange={(sensitivity) => setControls({ sensitivity })}
      />
      <Switch label="Balik sumbu Y" checked={controls.invertY} onChange={(invertY) => setControls({ invertY })} />
      <Switch
        label="Kurangi gerakan"
        hint="Bekukan awan, laut, angin, dan animasi dekor"
        checked={reduced}
        onChange={(value) => useGameStore.getState().configure(value)}
      />
      <ul className="keybinds" aria-label="Tombol">
        {bindings.map(([key, action]) => (
          <li key={key}>
            <kbd>{key}</kbd>
            <span>{action}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function MobileHudTab() {
  const hud = useSettings((s) => s.mobileHud);
  const setHud = useSettings((s) => s.setMobileHud);
  const preview = {
    "--hud-size": hud.size,
    "--hud-opacity": hud.opacity,
    "--hud-move-lift": `${hud.moveLift * .42}px`,
    "--hud-action-lift": `${hud.actionLift * .42}px`,
  } as CSSProperties;
  return (
    <div className="settings-group mobile-hud-settings">
      <p className="settings-note">Atur posisi dan ukuran kontrol sentuh khusus Workshop. Perubahan tersimpan di perangkat ini.</p>
      <div className="mobile-hud-preview" style={preview} data-stick-side={hud.hand} aria-label="Pratinjau tata letak kontrol">
        <span className="hud-preview-camera" aria-hidden="true" />
        {hud.minimap && <span className="hud-preview-map">Peta</span>}
        <span className="hud-preview-move">Gerak</span>
        <span className="hud-preview-actions"><span>Aksi</span><span>Kamera</span></span>
      </div>
      <Segmented label="Sisi joystick" value={hud.hand} options={[
        { value: "left", label: "Kiri" }, { value: "right", label: "Kanan" },
      ]} onChange={(hand) => setHud({ hand })} />
      <Slider label="Ukuran kontrol" value={hud.size} min={.9} max={1.25} step={.05} format={percent} onChange={(size) => setHud({ size })} />
      <Slider label="Opasitas kontrol" value={hud.opacity} min={.45} max={1} step={.05} format={percent} onChange={(opacity) => setHud({ opacity })} />
      <Slider label="Tinggi joystick" value={hud.moveLift} min={0} max={52} step={4} format={(v) => `${v} px`} onChange={(moveLift) => setHud({ moveLift })} />
      <Slider label="Tinggi tombol aksi" value={hud.actionLift} min={0} max={52} step={4} format={(v) => `${v} px`} onChange={(actionLift) => setHud({ actionLift })} />
      <Switch label="Minimap di HP" hint="Ditampilkan saat bermain dalam orientasi tegak" checked={hud.minimap} onChange={(minimap) => setHud({ minimap })} />
      <div className="settings-actions">
        <button type="button" className="pill-button ghost" onClick={() => setHud(defaultMobileHud)}>Reset HUD HP</button>
      </div>
    </div>
  );
}

function CrystalsTab() {
  const found = useGameStore((s) => s.found);
  const state = useGameStore.getState;
  return (
    <div className="settings-group">
      <div className="menu-crystals">
        <h3>
          Kristal {found.length} / {crystals.length}
        </h3>
        <ul>
          {crystals.map((c) => (
            <li key={c.id} className={found.includes(c.id) ? "seen" : ""}>
              <Icon name="crystal" size={16} />
              {found.includes(c.id) ? c.hint : "Belum ditemukan"}
            </li>
          ))}
        </ul>
      </div>
      <div className="settings-actions">
        <button type="button" className="pill-button" onClick={() => state().replayIntro()}>
          Putar intro lagi
        </button>
        <button type="button" className="pill-button" onClick={() => state().resetCrystals()}>
          Sembunyikan kristal lagi
        </button>
        <button type="button" className="pill-button ghost" onClick={() => useSettings.getState().reset()}>
          Reset pengaturan
        </button>
      </div>
    </div>
  );
}

/** Panel pengaturan (Esc / tombol pengaturan); kontrol kustom tanpa elemen form bawaan browser. */
export function SettingsPanel() {
  const open = useGameStore((s) => s.menuOpen);
  const [tab, setTab] = useState<Tab>("display");
  if (!open) return null;
  return (
    <Dialog title="Pengaturan" subtitle="Workshop Omen" onClose={() => useGameStore.getState().toggleMenu()}>
      <div className="tabs" role="tablist" aria-label="Kategori pengaturan">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            id={`tab-${item.id}`}
            aria-selected={tab === item.id}
            aria-controls={`panel-${item.id}`}
            className={tab === item.id ? "active" : ""}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === "display" && <DisplaySettings />}
        {tab === "graphics" && <GraphicsTab />}
        {tab === "audio" && <AudioTab />}
        {tab === "controls" && <ControlsTab />}
        {tab === "hud" && <MobileHudTab />}
        {tab === "crystals" && <CrystalsTab />}
      </div>
    </Dialog>
  );
}

