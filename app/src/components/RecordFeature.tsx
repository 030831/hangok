import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight, CircleMinus, Disc3, Pause, Play } from 'lucide-react';
import { byline, cover, headline } from '../player';
import { paletteFor } from '../palette';
import type { PickTrack } from '../discovery';
import { Heart } from './ui';

type Props = {
  track: PickTrack; index: number; count: number; category: string;
  reason?: string; playing: boolean; turn: (step:number) => void;
  play: () => void; dismiss: () => void;
};

export function RecordFeature({ track, index, count, category, reason, playing, turn, play, dismiss }: Props) {
  const [light, setLight] = useState<string>();
  const swipe = useRef<{x:number; y:number} | null>(null);
  const skipClick = useRef(false);
  const title = headline(track);
  const length = [...title].reduce((n,c) => n + (c.charCodeAt(0) > 0x2e7f ? 1.7 : 1), 0);
  useEffect(() => {
    let current = true;
    paletteFor(track.cover, cover(track,'4851')).then(color => {
      if (current) setLight(color?.glow);
    });
    return () => { current = false; };
  }, [track.cover]);

  return <article className="feature" aria-label="오늘의 발견" data-genre={track.category}
    style={{'--lamp':light ?? 'var(--stock)'} as CSSProperties}
    onKeyDown={e => {
      if (count > 1 && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.stopPropagation(); e.preventDefault(); turn(e.key === 'ArrowRight' ? 1 : -1);
      }
    }}>
    <button type="button" className="record-bay" onClick={e => {
      if (!skipClick.current || e.detail === 0) play();
      skipClick.current = false;
    }} aria-label={title + (playing ? ' 일시정지' : ' 재생')}
      onPointerDown={e => {
        if (!e.isPrimary) return;
        swipe.current = { x:e.clientX, y:e.clientY };
        skipClick.current = false;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerCancel={() => { swipe.current = null; }}
      onPointerUp={e => {
        if (!swipe.current) return;
        const dx = e.clientX - swipe.current.x;
        const dy = e.clientY - swipe.current.y;
        swipe.current = null;
        if (count > 1 && Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          skipClick.current = true; turn(dx < 0 ? 1 : -1);
        }
      }}>
      <AnimatePresence initial={false}>
        <motion.span className="press-kit" key={track.id} data-playing={playing}
          initial={{opacity:0, x:24}} animate={{opacity:1,x:0}} exit={{opacity:0,x:-24}}
          transition={{ duration:.32, ease:[.2,.76,.24,1] }}>
          <span className="black-disc" aria-hidden>
            <span className="label-print">
              <svg viewBox="0 0 100 100" fill="currentColor">
                <circle cx="50" cy="50" r="45" fill="none" stroke="currentColor" strokeWidth=".8"/>
                <circle cx="50" cy="50" r="30" fill="none" stroke="currentColor" strokeWidth=".55"/>
                <text x="50" y="31" textAnchor="middle" fontSize="13" fontWeight="800">한 곡</text>
                <text x="50" y="71" textAnchor="middle" fontSize="8" letterSpacing="1">STEREO</text>
                <text x="13" y="52" fontSize="7">33⅓</text>
                <text x="76" y="52" fontSize="7">A</text>
                <circle cx="50" cy="50" r="5"/>
              </svg>
            </span>
          </span>
          <span className="paper-jacket">
            <img src={cover(track,'b273')} alt="" draggable={false} fetchPriority="high" />
          </span>
        </motion.span>
      </AnimatePresence>
    </button>
    <div className="record-notes">
      <div className="feature-series">
        <Disc3 size={16} aria-hidden/>오늘의 발견
        <span>{category}</span><time>{track.len}</time>
      </div>
      <div aria-live="polite" aria-atomic="true" className="feature-caption">
        <motion.div key={track.id} initial={{opacity:0,y:5}} animate={{opacity:1,y:0}} transition={{duration:.24}}>
          <h2 title={title} data-length={length > 36 ? 'long' : length > 17 ? 'medium' : 'short'}>{title}</h2>
          <p className="feature-artist" title={byline(track)}>{byline(track)}</p>
          {reason && <p className="feature-reason" title={reason}>{reason}</p>}
        </motion.div>
      </div>
      <div className="feature-actions">
        <button type="button" className="primary-play" onClick={play}>
          {playing ? <Pause size={16} fill="currentColor" aria-hidden/> : <Play size={16} fill="currentColor" aria-hidden/>}
          {playing ? '일시정지' : '재생'}
        </button>
        <Heart t={track} className="spotlight-icon-btn size-11"/>
        <button type="button" className="spotlight-icon-btn size-11" title="이 곡 숨기기" aria-label={title + ' 숨기기'} onClick={dismiss}>
          <CircleMinus size={19} aria-hidden/>
        </button>
      </div>
    </div>
    {count > 1 && <div className="browse">
      <button type="button" aria-label="이전 추천곡 보기" onClick={() => turn(-1)}><ChevronLeft size={18} aria-hidden/></button>
      <span>{String(index + 1).padStart(2,'0')}<i> / </i>{String(count).padStart(2,'0')}</span>
      <button type="button" aria-label="다음 추천곡 보기" onClick={() => turn(1)}><ChevronRight size={18} aria-hidden/></button>
    </div>}
  </article>;
}
