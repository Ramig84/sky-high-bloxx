import { useEffect, useState, type ReactNode } from "react";
import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import roofSrc from "@/assets/roof-cap.webp";
import windCueSrc from "@/assets/wind-cue-soft.webp";
import { phoneArtwork } from "./artwork";
import { preload } from "./preload";
import { resetCoach } from "./coaching";

const { b1, b2, b3, bg0, craneSrc, hookSrc, cloudsSrc } = phoneArtwork;
const GUIDE_IMAGES = [b1, b2, b3, bg0, craneSrc, hookSrc, cloudsSrc, roofSrc, windCueSrc];

/** A small tower built from the game's own floor paintings; offsets are in percent of a floor's width. */
function Tower({ offsets, lean = 0, roof = false }: { offsets: number[]; lean?: number; roof?: boolean }) {
  const skins = [bg0, b1, b2, b3];
  return (
    <div className="guide-tower" style={{ transform: `rotate(${lean}deg)` }}>
      {roof && <img src={roofSrc} alt="" className="guide-roof" style={{ transform: `translateX(${offsets[offsets.length - 1] ?? 0}%)` }} />}
      {offsets.map((offset, i) => <img key={i} src={skins[i % skins.length]} alt="" className="guide-floor" style={{ transform: `translateX(${offset}%)` }} />).reverse()}
    </div>
  );
}

const PAGES: { title: string; art: ReactNode; body: ReactNode }[] = [
  {
    title: "Drop the floor",
    art: <div className="guide-crane"><img src={craneSrc} alt="" className="guide-beam" /><div className="guide-swing"><span className="guide-rope" /><img src={hookSrc} alt="" className="guide-hook" /><img src={b1} alt="" className="guide-hung" /></div></div>,
    body: <p>The crane swings each floor above your tower. <b>Tap anywhere</b> to release it. Reach the floor goal shown at the top to clear the level.</p>,
  },
  {
    title: "Perfect drops",
    art: <Tower offsets={[0, 0, 0]} />,
    body: <p>Land a floor dead centre for a <b>Perfect</b>. Perfects in a row build a combo worth more points, up to ×10, and light the windows below. An ordinary landing scores 10.</p>,
  },
  {
    title: "Balance and lives",
    art: <Tower offsets={[0, 16, 30]} lean={4} />,
    body: <p>Off-centre floors make the tower lean. The <b>Balance</b> bar reads Stable, Leaning, then Collapse risk, so land the next floors back over the middle. A missed floor or a collapse costs a life.</p>,
  },
  {
    title: "Weather",
    art: <div className="guide-weather"><span className="guide-wind" style={{ backgroundImage: `url(${windCueSrc})` }} /><img src={b2} alt="" className="guide-falling" /></div>,
    body: <ul>
      <li><b>Wind</b> (from Market) pushes falling floors. The painted arrow shows which way and warns before it turns.</li>
      <li><b>Sliding crane</b> (from Gardens) travels side to side as it swings.</li>
      <li><b>Rain</b> (from Rail Yard) makes off-centre floors slide outward.</li>
      <li><b>Fog and night</b> arrive in the highest districts.</li>
    </ul>,
  },
  {
    title: "Stars",
    art: <Tower offsets={[0, 0, 0]} roof />,
    body: <ul className="guide-stars">
      <li><Star className="fill-current" /> Reach the floor goal</li>
      <li><Star className="fill-current" /> Land enough Perfects</li>
      <li><Star className="fill-current" /> Lose no lives</li>
    </ul>,
  },
];

/** Illustrated guide, reachable from Settings and the pause menu. Reading it never changes play or progress. */
export function HowToPlay({ onClose }: { onClose: () => void }) {
  const [page, setPage] = useState(0);
  const [ready, setReady] = useState(false);
  const [tipsReset, setTipsReset] = useState(false);
  useEffect(() => {
    let live = true;
    const show = () => { if (live) setReady(true); };
    void preload({ images: GUIDE_IMAGES, sounds: [] }).then(show, show);
    return () => { live = false; };
  }, []);
  const current = PAGES[page] ?? PAGES[0]!;
  const last = page === PAGES.length - 1;
  return (
    <div className="guide-backdrop" role="dialog" aria-modal="true" aria-label="How to play" onPointerDown={e => e.stopPropagation()}>
      <div className="game-dialog hud-pill guide-card">
        <span className="hud-label">HOW TO PLAY · {page + 1} / {PAGES.length}</span>
        <h2 className="text-2xl font-extrabold">{current.title}</h2>
        <div className="guide-art" style={{ backgroundImage: `url(${cloudsSrc})` }} data-ready={ready ? "" : undefined} key={page}>{ready && current.art}</div>
        <div className="guide-body">{current.body}</div>
        {last && <>
          <Button variant="ghost" className="paper-btn h-11 w-full" disabled={tipsReset} onClick={() => { resetCoach(); setTipsReset(true); }}>Show in-game tips again</Button>
          {tipsReset && <span role="status" className="text-center text-sm">Tips will appear again as you play.</span>}
        </>}
        <div className="grid w-full grid-cols-2 gap-2">
          <Button variant="ghost" className="paper-btn h-12" onClick={() => (page === 0 ? onClose() : setPage(page - 1))}>{page === 0 ? "Close" : "Back"}</Button>
          <Button variant="ghost" className="plaque h-12 rounded-none font-extrabold" onClick={() => (last ? onClose() : setPage(page + 1))}>{last ? "Done" : "Next"}</Button>
        </div>
      </div>
    </div>
  );
}
