import { BaitArt, FishArt, RodArt, Shell } from "./TackleArt";
import { baits, equipBait, equipRod, rods, sell, species, tiers, type Bag } from "./angling";
import styles from "./Fishing.module.css";

type Props = { bag: Bag; update: (bag: Bag, message: string) => void };

export function Shop({ bag, update }: Props) {
  return (
    <div className={styles.shelf}>
      <div className={styles.headline}>
        <h3>Joran</h3>
        <span>Barang yang dibeli langsung dipakai.</span>
      </div>
      <div className={styles.rods}>
        {rods.map(rod => {
          const equipped = rod.id === bag.rod;
          const owned = bag.rods.includes(rod.id);
          return (
            <article key={rod.id} className={styles.item} data-chosen={equipped}>
              <div className={styles.picture} style={{ color: rod.color }}><RodArt rod={rod} /></div>
              <h4>{rod.name}</h4>
              <p>{rod.text}</p>
              <button type="button" data-buy={owned ? undefined : rod.id} data-equip={owned ? rod.id : undefined}
                disabled={equipped || (!owned && bag.shells < rod.price)}
                aria-label={(equipped ? "Sedang dipakai: " : owned ? "Pakai " : "Beli ") + rod.name + (owned ? "" : ", " + rod.price + " kerang")}
                onClick={() => update(equipRod(bag, rod), rod.name + " terpasang.")}>
                {equipped ? "Dipakai" : owned ? "Pakai" : <>Beli <Shell />{rod.price}</>}
              </button>
            </article>
          );
        })}
      </div>
      <div className={styles.headline}>
        <h3>Umpan</h3>
        <span>Satu umpan setiap lemparan.</span>
      </div>
      <div className={styles.baits}>
        {baits.map(bait => {
          const stock = bag.supplies[bait.id];
          const equipped = bait.id === bag.bait;
          return (
            <article key={bait.id} className={styles.bait} data-chosen={equipped}>
              <div className={styles.baitImage}><BaitArt bait={bait} /></div>
              <div className={styles.baitText}>
                <h4>{bait.name} <small>×{bait.price ? stock : "∞"}</small></h4>
                <p>{bait.text}</p>
              </div>
              <div className={styles.baitActions}>
                {(!bait.price || stock > 0) && <button type="button" data-equip={bait.id} disabled={equipped}
                  aria-label={(equipped ? "Sedang dipakai: " : "Pakai ") + bait.name}
                  onClick={() => update(equipBait(bag, bait), bait.name + " terpasang.")}>
                  {equipped ? "Dipakai" : "Pakai"}
                </button>}
                {!!bait.price && <button type="button" data-buy={bait.id} disabled={bag.shells < bait.price}
                  aria-label={"Beli " + bait.pack + " " + bait.name + ", " + bait.price + " kerang"}
                  onClick={() => update(equipBait(bag, bait, true), "+" + bait.pack + " " + bait.name + " · langsung terpasang.")}>
                  Beli {bait.pack} <Shell />{bait.price}
                </button>}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

export function Book({ bag, update }: Props) {
  return (
    <div className={styles.shelf}>
      <div className={styles.headline}>
        <h3>{Object.keys(bag.book).length}/{species.length} jenis</h3>
        <span>Jual ikan untuk mendapat kerang. Rekor tetap tersimpan.</span>
      </div>
      <div className={styles.album}>
        {species.map(fish => {
          const entry = bag.book[fish.id];
          const tier = tiers[fish.tier];
          return (
            <article className={styles.item} key={fish.id} data-collected={!!entry}>
              <div className={styles.picture} style={{ color: tier.color }}><FishArt fish={fish} /></div>
              <strong className={styles.rarity} style={{ color: tier.color }}>{tier.name}</strong>
              <h4>{fish.name}</h4>
              <p>{entry ? "Rekor " + entry.best + " cm · Stok " + entry.stock : "Belum tertangkap"}</p>
              <button type="button" disabled={!entry?.stock} data-sell={fish.id}
                aria-label={"Jual satu " + fish.name + ", " + fish.price + " kerang"}
                onClick={() => update(sell(bag, fish), fish.name + " terjual · +" + fish.price + " kerang")}>
                Jual 1 <Shell />{fish.price}
              </button>
            </article>
          );
        })}
      </div>
    </div>
  );
}
