import { useEffect, useRef, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { Tooltip } from 'radix-ui';
import { Heart as HeartIcon } from 'lucide-react';
import { useStore, cn, type Track } from '../store';
import { credits, toggleLike } from '../player';

/** A key on the keyboard, drawn as a key. */
export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="grid h-5 min-w-5 place-items-center rounded-[5px] border border-ink/15 bg-ink/[0.08] px-1 font-mono text-[10.5px] leading-none text-ink/70">
      {children}
    </kbd>
  );
}

/** What a control does, shown beside it on hover or focus, with the key that does the same thing. */
export function Tip({ label, keys, side = 'top', children }: { label: string; keys?: string; side?: 'top' | 'right' | 'bottom' | 'left'; children: ReactNode }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          side={side}
          sideOffset={10}
          collisionPadding={8}
          className="z-[60] flex origin-(--radix-tooltip-content-transform-origin) animate-pop items-center gap-2 rounded-lg border border-ink/14 bg-surface/96 px-2.5 py-1.5 text-[12px] text-ink shadow-[0_10px_30px_rgb(0_0_0/0.25)] backdrop-blur-md"
        >
          {label}
          {keys && <span className="flex gap-1">{keys.split(' ').map(k => <Kbd key={k}>{k}</Kbd>)}</span>}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

/** Who made it, on one line, the same wherever a song is named: the players, then for a piano piece its composer, a shade quieter. */
export function By({ t }: { t: Track }) {
  const { by, composer } = credits(t);
  return <>{by}{composer && <span className="opacity-65"> · {composer}</span>}</>;
}

/** The heart: puts a song on the list of liked songs, or takes it off. */
export function Heart({ t, tip, className }: { t: Track; tip?: boolean; className?: string }) {
  const on = useStore(s => s.ids.has(t.id));
  const first = useRef(true);                       // the pop is for a press, not for appearing on the page
  useEffect(() => { first.current = false; }, []);
  const label = on ? '곡 목록에서 빼기' : '좋아요 · 곡 목록에 넣기';
  const button = (
    <motion.button
      type="button"
      aria-pressed={on}
      whileTap={{ scale: 0.82 }}
      onClick={e => { e.stopPropagation(); toggleLike(t); }}
      className={cn('grid place-items-center rounded-full outline-none transition-colors focus-visible:ring-1 focus-visible:ring-ink/70', on ? 'text-accent' : 'text-ink/60 hover:text-ink', className)}
    >
      <motion.span key={String(on)} initial={first.current ? false : { scale: 0.5 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 520, damping: 15 }}>
        <HeartIcon className={cn('size-[1.05rem]', on && 'fill-current')} aria-hidden />
      </motion.span>
      <span className="sr-only">{label}</span>
    </motion.button>
  );
  return tip ? <Tip label={label} keys="F">{button}</Tip> : button;
}
