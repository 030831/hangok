import { useState } from 'react';
import { motion } from 'motion/react';
import { Popover } from 'radix-ui';
import { Box, Check, Compass, Disc3, HardDrive, Library, Search, Palette, Download, Keyboard, ListMusic, Share, Smartphone } from 'lucide-react';
import { setAngle, setLook, setVortexOn, useStore, cn, type Look } from '../store';
import { say, setList, setView } from '../player';
import { useCompactToast } from '../hooks';
import { promptInstall, usePwa } from '../pwa';
import { Toast } from './Overlays';
import { Kbd, Tip } from './ui';

const KEYS: [string, string][] = [
  ['Space', '재생 · 멈춤'], ['← →', '이전 · 다음 곡'], ['↑ ↓', '소리 크기'], ['M', '음소거'],
  ['S', '섞어 듣기'], ['R', '한 곡 반복'], ['F', '좋아요 · 곡 목록에 넣고 빼기'],
  ['1 2 3', '테마 전환 (킷사·스위스·시네마)'], ['A', '3D 카메라 앵글 (3/4 · 상단)'],
  ['E', '이퀄라이저 표시 · 숨김'], ['V', '비주얼라이저 전환 (BAR·WAVE·VU)'], ['Z', '집중 감상 모드'], ['W', '실제 탭 오디오에 맞추기'],
  ['H', '메인 페이지'], ['T', '턴테이블'], ['L', '곡 목록'], ['/', '곡 목록에서 찾기'],
];
const LOOK_OPTIONS: [Look, string, string, string, string][] = [
  ['kissa', '재즈 킷사', '#2c1d14', '#edbc56', '따뜻한 월넛 & 브라스'],
  ['swiss', '스위스', '#f4efe5', '#e54b16', '라이트 갤러리 & 브라운'],
  ['cinema', '시네마', '#0e162c', '#acbbff', '옵시디언 & 오로라'],
];

const round = 'grid size-9 place-items-center border transition-colors';
const idle = 'border-[var(--border-subtle)] bg-ink/[0.04] text-ink/72 hover:border-[var(--border-strong)] hover:bg-ink/[0.09] hover:text-ink';

/** One-tap PWA install when supported by the browser, or a concise 2-step guide on Samsung Internet / Safari. */
function InstallApp() {
  const { standalone, canPrompt, installed, platform } = usePwa();
  const isSwiss = useStore(s => s.look === 'swiss');
  const [guideOpen, setGuideOpen] = useState(false);

  if (standalone || installed) return null;

  const onInstall = async () => {
    if (canPrompt) {
      const outcome = await promptInstall();
      if (outcome === 'accepted') say('홈 화면에 "한 곡" 앱을 설치했습니다.');
      return;
    }
    setGuideOpen(v => !v);
  };

  const steps = platform === 'android'
    ? [
        '브라우저 오른쪽 메뉴(⋮ 또는 ≡)를 누릅니다.',
        '"홈 화면에 추가" 또는 "앱 설치"를 누르면 갤럭시 홈 화면에 단독 앱으로 저장됩니다.',
      ]
    : platform === 'ios'
      ? [
          'Safari 하단 공유 버튼(□↑)을 누릅니다.',
          '"홈 화면에 추가"를 누르면 전체 화면 앱으로 열립니다.',
        ]
      : [
          '주소창 오른쪽의 설치 아이콘(또는 Chrome/Edge 메뉴 → 앱 설치)을 누릅니다.',
          '설치하면 컴퓨터·맥북 독(Dock)이나 바탕화면에서 독립 앱처럼 바로 열립니다.',
        ];

  return (
    <Popover.Root open={guideOpen} onOpenChange={setGuideOpen}>
      <Tip label="앱으로 설치 (홈 화면에 추가)" side="bottom">
        <Popover.Trigger asChild>
          <button
            type="button"
            onClick={e => {
              if (canPrompt) {
                e.preventDefault();
                onInstall();
              }
            }}
            className={cn(
              'flex h-9 items-center gap-1.5 border border-[var(--border-subtle)] bg-ink/[0.04] px-2.5 text-[12.5px] font-medium text-ink/80 transition-colors hover:border-[var(--border-strong)] hover:bg-ink/[0.09] hover:text-ink data-[state=open]:border-accent/55 data-[state=open]:text-accent sm:px-3',
              isSwiss ? 'rounded-[5px]' : 'rounded-full',
              canPrompt && 'border-accent/40 text-accent hover:border-accent/70',
            )}
          >
            <Download className="size-[0.95rem] shrink-0" aria-hidden />
            <span className="hidden">앱 설치</span>
            <span className="sr-only">앱으로 설치</span>
          </button>
        </Popover.Trigger>
      </Tip>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={10}
          collisionPadding={12}
          className="z-[60] w-80 origin-(--radix-popover-content-transform-origin) animate-pop rounded-2xl border border-ink/14 bg-surface/96 p-5 shadow-[0_24px_70px_rgb(0_0_0/0.35)] backdrop-blur-xl outline-none"
        >
          <div className="flex items-center gap-2 text-[13.5px] font-semibold text-ink">
            {platform === 'ios' ? <Share className="size-4 text-accent" aria-hidden /> : <Smartphone className="size-4 text-accent" aria-hidden />}
            홈 화면에 앱으로 설치
          </div>
          <p className="mt-2 text-[12.5px] leading-relaxed text-ink/65">
            브라우저 주소창 없이 단독 앱처럼 열리고, 컴퓨터가 꺼져 있어도 휴대폰·맥북에서 언제든 바로 들을 수 있습니다.
          </p>
          <ol className="mt-3.5 grid gap-2 text-[12.5px] leading-relaxed text-ink/85">
            {steps.map((step, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span className="mt-0.5 grid size-4.5 shrink-0 place-items-center rounded-full bg-accent/15 font-mono text-[10.5px] font-semibold text-accent">{idx + 1}</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function LookSwitcher() {
  const look = useStore(s => s.look);
  const angle = useStore(s => s.angle);
  const view = useStore(s => s.view);
  const vortexOn = useStore(s => s.vortexOn);
  const hasPersonal = useStore(s => s.hasPersonalData);

  return <div className="w-60">
    <div role="radiogroup" aria-label="테마 선택" className="grid gap-0.5">
      {LOOK_OPTIONS.map(([id, label, base, highlight, desc]) =>
        <Popover.Close key={id} asChild>
          <button role="radio" aria-checked={look===id} onClick={() => setLook(id)}
            className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-ink/[0.08]">
            <span className="size-6 shrink-0 rounded-full border border-ink/20" style={{background: 'linear-gradient(125deg,' + base + ' 56%,' + highlight + ' 56%)'}}/>
            <span className="min-w-0 flex-1">
              <span className="block text-[13.5px] font-semibold leading-tight text-ink">{label}</span>
              <span className="block truncate text-[11px] text-[var(--muted)]">{desc}</span>
            </span>
            {look===id && <Check className="ml-auto shrink-0 text-accent" size={16}/>}
          </button>
        </Popover.Close>)}
    </div>
    {view==='play' && <button className="mt-2 flex w-full items-center gap-3 border-t border-ink/15 px-3 pt-3 pb-1 text-sm"
      onClick={() => setAngle(angle === 'lounge' ? 'top' : 'lounge')}>
      <Box size={18}/>{angle==='lounge'?'위에서 보기':'비스듬히 보기'}
    </button>}

    <div className="mt-2.5 flex items-center justify-between border-t border-ink/15 px-2 pt-3 pb-0.5">
      <span className="text-[12.5px] font-semibold text-ink/90">블랙홀 보텍스</span>
      <button
        type="button"
        aria-pressed={vortexOn}
        onClick={() => setVortexOn(!vortexOn)}
        className={cn(
          'rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors',
          vortexOn ? 'border-accent/55 bg-accent/15 text-accent' : 'border-ink/20 text-ink/55 hover:text-ink',
        )}
      >
        {vortexOn ? '켜짐' : '꺼짐'}
      </button>
    </div>

    <Popover.Close asChild>
      <button
        type="button"
        onClick={() => useStore.setState({ dataOpen: true })}
        className="mt-2 flex w-full items-center justify-between gap-2 border-t border-ink/15 px-2 pt-2.5 pb-0.5 text-[12.5px] font-semibold text-ink/90 transition-colors hover:text-accent"
      >
        <span className="flex items-center gap-2"><HardDrive size={15} aria-hidden />내 데이터 동기화</span>
        <span className={cn('text-[11px] font-medium', hasPersonal ? 'text-accent' : 'text-[var(--muted)]')}>
          {hasPersonal ? '적용 중' : '불러오기'}
        </span>
      </button>
    </Popover.Close>
  </div>;
}

/** Every key the page answers to, behind one button. */
function Shortcuts() {
  const isSwiss = useStore(s => s.look === 'swiss');
  return (
    <Popover.Root>
      <Tip label="단축키" side="bottom">
        <Popover.Trigger asChild>
          <button type="button" className={cn(round, isSwiss ? 'rounded-[5px]' : 'rounded-full', idle, 'data-[state=open]:border-ink/45 data-[state=open]:text-ink')}>
            <Keyboard className="size-[1.05rem]" />
            <span className="sr-only">단축키</span>
          </button>
        </Popover.Trigger>
      </Tip>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={10}
          collisionPadding={12}
          className="z-[60] w-84 origin-(--radix-popover-content-transform-origin) animate-pop rounded-2xl border border-ink/14 bg-surface/96 p-5 shadow-[0_24px_70px_rgb(0_0_0/0.35)] backdrop-blur-xl outline-none"
        >
          <p className="micro-label text-accent">SHORTCUTS</p>
          <p className="mt-0.5 text-[14px] font-semibold text-ink">키보드 단축키</p>
          <dl className="mt-3 grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-[12.5px]">
            {KEYS.map(([keys, what]) => (
              <div key={keys} className="contents">
                <dt className="flex gap-1">{keys.split(' ').map(k => <Kbd key={k}>{k}</Kbd>)}</dt>
                <dd className="text-ink/85">{what}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 border-t border-ink/10 pt-3 text-[12px] leading-relaxed text-ink/55">LP를 잡고 돌리면 재생 위치가 움직이고, 오른쪽의 작은 앨범을 누르면 다음 곡으로 넘어갑니다.</p>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

const sections = [['발견',Compass],['보관함',Library],['검색',Search],['턴테이블',Disc3]] as const;

export function MainNav({mobile = false}: {mobile?: boolean}) {
  const active = useStore(s => s.view === 'play' ? '턴테이블' : s.page);
  const isSwiss = useStore(s => s.look === 'swiss');
  return <nav aria-label="음악 탐색" className={mobile ? 'mobile-nav' : 'main-nav'}>
    {sections.map(([name, Icon]) => {
      const isCurrent = name === active;
      return (
        <button
          key={name}
          type="button"
          aria-current={isCurrent ? 'page' : undefined}
          onClick={() => {
            if (name === '턴테이블') return setView('play');
            useStore.setState({page:name});
            setView('home');
          }}
        >
          {!mobile && isCurrent && (
            <motion.span
              layoutId="main-nav-pill"
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              className={cn(
                'pointer-events-none absolute inset-0 border bg-surface-2 shadow-sm',
                isSwiss ? 'rounded-[4px] border-ink/22' : 'rounded-full border-[var(--border-strong)]',
              )}
            />
          )}
          <span className="relative z-10 inline-flex items-center gap-1.5">
            <Icon size={mobile ? 20 : 15} aria-hidden />
            {name}
          </span>
        </button>
      );
    })}
  </nav>;
}

export function TopBar() {
  const open = useStore(s => s.listOpen);
  const backend = useStore(s => s.backend);
  const linked = useStore(s => s.linked);
  const focus = useStore(s => s.focus);
  const look = useStore(s => s.look);
  const connected = linked && backend !== 'pending';
  const view = useStore(s => s.view);
  const compactToast = useCompactToast();
  const isSwiss = look === 'swiss';
  const activeLook = LOOK_OPTIONS.find(([id]) => id === look) ?? LOOK_OPTIONS[0];

  if (focus && view === 'play') return <header aria-hidden className="h-2" />;

  return (
    <header
      className="room-header pointer-events-auto relative z-10 px-[clamp(0.85rem,2.4vw,2.5rem)] py-[max(0.65rem,env(safe-area-inset-top))] sm:py-2.5"
    >
      <div className="flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <Tip label={open ? '목록 접기' : '목록 펴기'} keys="L" side="bottom">
            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={() => setList(!open)}
              aria-pressed={open}
              className={cn('flex h-9 shrink-0 items-center gap-1.5 border px-3 text-xs font-semibold transition-colors max-[360px]:px-2', isSwiss ? 'rounded-[5px]' : 'rounded-full', open ? 'border-accent/55 bg-accent/[0.14] text-accent' : idle)}
            >
              <ListMusic className="size-[1.05rem]" />
              <span>곡 목록</span>
            </motion.button>
          </Tip>
          <button type="button" className="room-logo" aria-label="한 곡 홈" onClick={() => {useStore.setState({page:'발견'}); setView('home');}}>
            <svg width="26" height="26" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden>
              <circle cx="14" cy="14" r="12"/><circle cx="14" cy="14" r="4" fill="currentColor" stroke="none"/>
              <path d="M6 14a8 8 0 0 1 8-8m8 8a8 8 0 0 1-8 8" strokeLinecap="round"/>
            </svg>
            <span className="max-[370px]:hidden">한 곡</span>
          </button>
          <MainNav/>
        </div>

        {/* inline toast only when screen is wide and tall enough so wrapped text never overlaps the 3D turntable */}
        {!compactToast && (
          <div className="pointer-events-none relative h-9 min-w-0 flex-1">
            <div className="absolute inset-x-0 top-0 mx-auto flex max-w-[36rem] justify-center"><Toast /></div>
          </div>
        )}

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <Popover.Root>
            <Tip label="테마 · 보텍스 설정" keys="1 2 3" side="bottom">
              <Popover.Trigger asChild>
                <button
                  type="button"
                  aria-label={`테마 설정 (현재 ${activeLook[1]})`}
                  className={cn(
                    'flex h-9 items-center gap-2 border px-2.5 text-[12px] font-semibold transition-colors lg:px-3',
                    isSwiss ? 'rounded-[5px]' : 'rounded-full',
                    idle,
                  )}
                >
                  <span
                    aria-hidden
                    className="size-3.5 shrink-0 rounded-full border border-ink/25"
                    style={{ background: `linear-gradient(125deg, ${activeLook[2]} 52%, ${activeLook[3]} 52%)` }}
                  />
                  <span className="hidden whitespace-nowrap lg:inline">{activeLook[1]}</span>
                  <Palette className="size-3.5 opacity-70 lg:hidden" aria-hidden />
                </button>
              </Popover.Trigger>
            </Tip>
            <Popover.Portal>
              <Popover.Content align="end" sideOffset={10} collisionPadding={10} className={cn('z-50 border border-[var(--border-strong)] bg-surface-2 p-3 shadow-2xl outline-none', isSwiss ? 'rounded-[6px]' : 'rounded-2xl')}>
                <LookSwitcher />
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
          <InstallApp />
          <button
            type="button"
            onClick={() => useStore.setState({ setupOpen: true })}
            className={cn(
              'flex h-9 items-center gap-1.5 px-3 text-[12px] font-semibold transition-colors sm:gap-2 sm:px-3.5 sm:text-[12.5px]',
              isSwiss ? 'rounded-[5px]' : 'rounded-full',
              connected
                ? (isSwiss
                  ? 'border border-[#15803d]/45 bg-[#15803d]/10 text-[#15803d] hover:bg-[#15803d]/18'
                  : 'border border-[#1DB954]/50 bg-[#1DB954]/[0.14] text-[#4ade80] hover:bg-[#1DB954]/[0.22]')
                : 'border border-[var(--border-subtle)] bg-ink/[0.05] text-ink hover:border-[var(--border-strong)] hover:bg-ink/[0.1]',
            )}
          >
            <i
              className={cn(
                'size-2 shrink-0 rounded-full transition-colors',
                connected
                  ? 'bg-[#1ED760] shadow-[0_0_8px_#1DB954]'
                  : backend === 'pending'
                    ? 'animate-pulse bg-[#1ED760]/80'
                    : 'bg-ink/40',
              )}
            />
            <span className="whitespace-nowrap">
              <span className="spotify-label-prefix max-[440px]:hidden">Spotify </span>
              {connected ? '연결됨' : backend === 'pending' ? '연결 중…' : '연결'}
            </span>
          </button>
          <div className="header-shortcuts max-[959px]:hidden"><Shortcuts /></div>
        </div>
      </div>

    </header>
  );
}
