import { useCallback } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { useStore, cn } from '../store';
import { mountEmbed, say } from '../player';

/** Spotify's own player bar, in the controls until the account is connected. Its contents are made by Spotify's script, not by React. */
export function EmbedDock() {
  const host = useCallback((el: HTMLDivElement | null) => { mountEmbed(el); }, []);
  const look = useStore(s => s.look);
  return (
    <div
      className={cn(
        'relative w-[min(22.5rem,100%)] overflow-hidden rounded-xl p-[2px]',
        look === 'kissa' && 'bg-[linear-gradient(180deg,rgb(224_188_120/0.24),rgb(224_188_120/0.05))] shadow-[0_12px_36px_-10px_rgb(0_0_0/0.85)]',
        look === 'swiss' && 'border border-ink/15 bg-ink/[0.06] shadow-[0_6px_18px_-8px_rgb(22_21_19/0.22)]',
        look === 'cinema' && 'border border-ink/[0.12] bg-surface/80 shadow-[0_14px_40px_-10px_rgb(0_0_0/0.9)]',
      )}
    >
      <div ref={host} className="h-20 w-full overflow-hidden rounded-[10px] bg-[#1c1a18] [&_iframe]:block" />
    </div>
  );
}

/** One line of news: errors, the 30-second-preview warning, a song put on the list or taken off it (with a way to it, or back).
    Only the pill itself; where it goes is up to whoever holds it. It is held in the empty middle of the top bar (TopBar.tsx),
    the one place on the stage with nothing under it: not the title, not the equaliser, not the controls, not the list.
    A long line grows downwards from there. In a narrow window, where the bar has no middle, it lies over the top (App.tsx). */
export function Toast() {
  const notice = useStore(s => s.notice);
  const act = useStore(s => s.act);
  const isSwiss = useStore(s => s.look === 'swiss');
  return (
    <AnimatePresence mode="wait">
      {notice && (
        <motion.div
          role="status"
          key={notice}
          initial={{ opacity: 0, y: -8, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4, transition: { duration: 0.14 } }}
          transition={{ type: 'spring', stiffness: 380, damping: 30 }}
          className={cn(
            'pointer-events-auto flex w-max max-w-full items-start gap-2.5 border border-[var(--border-strong)] bg-surface/96 py-[0.4375rem] pl-3.5 pr-[0.4375rem] text-[13px] leading-[1.45] text-ink/90 shadow-[0_14px_40px_-12px_rgb(0_0_0/0.35)]',
            isSwiss ? 'rounded-[6px]' : 'rounded-[1.125rem]',
          )}
        >
          <i aria-hidden className="mt-[0.4rem] size-1.5 shrink-0 rounded-full bg-accent shadow-[0_0_10px_var(--accent)]" />
          {/* the offer follows the last word like one more word, so the line keeps the whole width of the pill */}
          <p className="min-w-0 text-pretty">
            {notice}
            {/* a wide space, not a margin: it falls away when the offer starts a line of its own */}
            {act && <span className="tracking-[0.35em]">{' '}</span>}
            {act && <button type="button" onClick={act.run} className="-my-1 inline-block whitespace-nowrap rounded-full bg-ink/[0.11] px-2.5 text-[12.5px] font-semibold leading-[1.3125rem] text-ink transition-colors hover:bg-ink/[0.2]">{act.label}</button>}
          </p>
          <button type="button" aria-label="닫기" onClick={() => say('')} className="-my-px grid size-[1.3125rem] shrink-0 place-items-center rounded-full text-ink/45 transition-colors hover:bg-ink/10 hover:text-ink"><X className="size-3.5" /></button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
