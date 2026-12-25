import { useStore } from '../store';
import { headline } from '../player';

/** Three distinct architectural rooms unified across both Home and Stage views.
    Pure GPU radial/linear gradients only (zero full-viewport CSS blur or SVG noise filters)
    so frame pacing stays locked even alongside the 3D WebGL turntable. */
export function Backdrop() {
  const t = useStore(s => s.queue[s.i]);
  const view = useStore(s => s.view);
  const look = useStore(s => s.look);
  const title = t ? headline(t) : '';
  const isHome = view === 'home';

  if (look === 'swiss') {
    return (
      <div className="fixed inset-0 z-0 overflow-hidden bg-room transition-colors duration-500" aria-hidden>
        {/* Subtle archival watercolor wash reacting to the current album palette */}
        <div
          className="absolute inset-0"
          style={{
            background: isHome
              ? 'radial-gradient(60% 50% at 18% 10%, color-mix(in oklab, var(--glow) 7%, transparent), transparent 68%), radial-gradient(50% 45% at 88% 85%, color-mix(in oklab, var(--accent) 5%, transparent), transparent 72%)'
              : 'radial-gradient(62% 54% at 22% 16%, color-mix(in oklab, var(--glow) 11%, transparent), transparent 68%), radial-gradient(56% 52% at 84% 82%, color-mix(in oklab, var(--accent) 8%, transparent), transparent 70%)',
          }}
        />
        {/* Crisp Swiss 8-column architectural hairline grid */}
        <div
          className={isHome ? 'absolute inset-0 opacity-[0.42]' : 'absolute inset-0 opacity-[0.75]'}
          style={{
            backgroundImage:
              'linear-gradient(to right, rgb(22 21 19 / 0.055) 1px, transparent 1px), linear-gradient(to bottom, rgb(22 21 19 / 0.04) 1px, transparent 1px)',
            backgroundSize: '12.5% 100%, 100% 112px',
          }}
        />
        <div className="absolute inset-0 bg-[radial-gradient(110%_95%_at_50%_42%,transparent_36%,rgb(154_142_122/0.22)_100%)]" />
      </div>
    );
  }

  if (look === 'cinema') {
    return (
      <div className="fixed inset-0 z-0 overflow-hidden bg-room transition-colors duration-500" aria-hidden>
        {/* Luminous obsidian aurora wash tinted by album palette */}
        <div
          className="absolute inset-0"
          style={{
            background: isHome
              ? 'radial-gradient(64% 52% at 22% 8%, color-mix(in oklab, var(--glow) 11%, transparent), transparent 68%), radial-gradient(54% 48% at 88% 86%, color-mix(in oklab, var(--accent) 7%, transparent), transparent 72%)'
              : 'radial-gradient(64% 56% at 24% 12%, color-mix(in oklab, var(--glow) 16%, transparent), transparent 68%), radial-gradient(60% 52% at 82% 84%, color-mix(in oklab, var(--accent) 11%, transparent), transparent 70%)',
          }}
        />
        {/* Subtle cinema projector cone */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'conic-gradient(from 156deg at 18% -8%, transparent 0deg, color-mix(in oklab, var(--accent) 5%, transparent) 18deg, rgb(255 255 255 / 0.015) 30deg, transparent 54deg)',
          }}
        />
        {/* Concentric orbital sound-ripple rings behind the 3D stage */}
        {!isHome && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="relative -translate-y-[8%]">
              <i className="block size-[min(56vw,38rem)] rounded-full border border-ink/[0.06]" />
              <i className="absolute left-1/2 top-1/2 block size-[min(74vw,52rem)] -translate-x-1/2 -translate-y-1/2 rounded-full border border-accent/[0.11]" />
              <i className="absolute left-1/2 top-1/2 block size-[min(92vw,66rem)] -translate-x-1/2 -translate-y-1/2 rounded-full border border-ink/[0.035]" />
            </div>
          </div>
        )}
        {/* Monumental backdrop display type physically behind the 3D turntable */}
        {!isHome && title && (
          <div className="pointer-events-none absolute inset-x-0 top-[20%] flex select-none flex-col items-center justify-center overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_18%,black_82%,transparent)]">
            <p className="type-display whitespace-nowrap text-[clamp(6.5rem,15.5vw,16.5rem)] leading-[0.9] tracking-[-0.04em] text-ink/[0.055]">
              {title}
            </p>
          </div>
        )}
        <div className="absolute inset-0 bg-[radial-gradient(112%_92%_at_50%_40%,transparent_26%,rgb(2_3_8/0.86)_100%)]" />
      </div>
    );
  }

  /* 01 KISSA: Warm smoked-walnut espresso room with overhead tungsten spotlight & subtle brass reflection */
  return (
    <div className="fixed inset-0 z-0 overflow-hidden bg-room transition-colors duration-500" aria-hidden>
      <div
        className="absolute inset-0"
        style={{
          background: isHome
            ? 'radial-gradient(66% 52% at 50% 8%, color-mix(in oklab, var(--glow) 11%, transparent), transparent 68%), radial-gradient(54% 48% at 86% 88%, color-mix(in oklab, var(--accent) 6%, transparent), transparent 72%)'
            : 'radial-gradient(66% 54% at 50% 16%, color-mix(in oklab, var(--glow) 18%, transparent), transparent 68%), radial-gradient(54% 48% at 86% 88%, color-mix(in oklab, var(--accent) 8%, transparent), transparent 72%)',
        }}
      />
      {/* Faint brass hairline vignette around room perimeter */}
      <div className="absolute inset-0 bg-[radial-gradient(118%_96%_at_50%_38%,transparent_32%,rgb(0_0_0/0.78)_100%)]" />
    </div>
  );
}
