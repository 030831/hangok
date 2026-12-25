import { useEffect, useState } from 'react';
import { Dialog } from 'radix-ui';
import { Check, Copy, Download, HardDrive, Smartphone, Trash2, Upload } from 'lucide-react';
import { useStore, cn } from '../store';
import { REDIRECT, clientId, connect, session } from '../auth';
import { clearPersonalData, disconnect, exportPersonalData, importPersonalData } from '../player';

/** Where the listener pastes the Client ID of their own Spotify app. */
export function ConnectDialog() {
  const open = useStore(s => s.setupOpen);
  const linked = useStore(s => s.linked) || !!session();
  const isSwiss = useStore(s => s.look === 'swiss');
  const [id, setId] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState<'' | 'uri' | 'link'>('');

  useEffect(() => { if (open) { setId(clientId()); setError(''); setCopied(''); } }, [open]);

  const copy = async (text: string, kind: 'uri' | 'link') => {
    try { await navigator.clipboard.writeText(text); setCopied(kind); setTimeout(() => setCopied(''), 2000); } catch { /* ignore */ }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const value = id.trim();
    if (!/^[0-9a-f]{32}$/i.test(value)) {
      setError('Client ID는 영문·숫자 32자입니다. Spotify 앱 화면의 Client ID를 그대로 붙여 넣어 주세요.');
      return;
    }
    connect(value);
  };

  const savedCid = id.trim();
  const hasValidCid = /^[0-9a-f]{32}$/i.test(savedCid);
  const shareUrl = `${REDIRECT}?cid=${savedCid}`;

  return (
    <Dialog.Root open={open} onOpenChange={v => useStore.setState({ setupOpen: v })}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-md" />
        <Dialog.Content className={cn('fixed left-1/2 top-1/2 z-[61] max-h-[90dvh] w-[min(34.5rem,calc(100vw-1.75rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto border border-[var(--border-strong)] bg-surface p-6 shadow-[0_40px_110px_rgb(0_0_0/0.45)] outline-none sm:p-7', isSwiss ? 'rounded-[6px]' : 'rounded-2xl')}>
          <div className="flex items-center justify-between gap-3">
            <Dialog.Title className={cn('type-display text-2xl sm:text-3xl', isSwiss ? 'text-ink' : 'text-accent')}>Spotify 연결</Dialog.Title>
            {linked && (
              <span className={cn('inline-flex items-center gap-1.5 border px-3 py-1 text-[12px] font-semibold', isSwiss ? 'rounded-[5px] border-[#15803d]/45 bg-[#15803d]/10 text-[#15803d]' : 'rounded-full border-[#1DB954]/50 bg-[#1DB954]/15 text-[#4ade80]')}>
                <i className="size-2 rounded-full bg-[#1ED760] shadow-[0_0_8px_#1DB954]" />연결됨
              </span>
            )}
          </div>
          <Dialog.Description className="mt-3 text-[13.5px] leading-relaxed text-ink/75 sm:text-[14px]">
            연결하면 메인 페이지에서 Spotify의 모든 곡을 찾아 하트로 곡 목록에 넣을 수 있고, 맞춤 추천이 늘어나며, PC·맥북에서 소리 크기를 조절할 수 있습니다. 여기서 누르는 좋아요는 Spotify에도 함께 반영됩니다.
          </Dialog.Description>
          <ol className="mt-5 grid gap-3 text-[13.5px] leading-relaxed text-ink/75 sm:text-[14px]">
            <li className="flex items-start gap-3">
              <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-accent/15 font-mono text-[11px] font-semibold text-accent">1</span>
              <span>
                <a className="font-medium text-ink underline decoration-ink/35 underline-offset-4 hover:decoration-ink" href="https://developer.spotify.com/dashboard" target="_blank" rel="noopener">developer.spotify.com/dashboard</a>에서 내 앱 설정(<b className="font-semibold text-ink">Settings</b>)을 엽니다.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-accent/15 font-mono text-[11px] font-semibold text-accent">2</span>
              <span className="min-w-0">
                <b className="font-semibold text-ink">Redirect URIs</b>에 현재 주소를 추가하고 저장합니다.
                <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <code className="max-w-full select-all break-all rounded-md border border-ink/12 bg-ink/[0.07] px-2 py-1 font-mono text-[12px] text-ink">{REDIRECT}</code>
                  <button type="button" onClick={() => copy(REDIRECT, 'uri')} className="inline-flex shrink-0 items-center gap-1 rounded-md border border-ink/15 bg-ink/[0.06] px-2 py-1 text-[11.5px] font-medium text-ink/85 transition-colors hover:border-ink/40 hover:text-ink">
                    {copied === 'uri' ? <><Check className={cn('size-3', isSwiss ? 'text-[#15803d]' : 'text-[#4ade80]')} />복사됨</> : <><Copy className="size-3" />복사</>}
                  </button>
                </span>
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-accent/15 font-mono text-[11px] font-semibold text-accent">3</span>
              <span>앱 화면의 <b className="font-semibold text-ink">Client ID</b>를 아래에 붙여 넣고 연결합니다.</span>
            </li>
          </ol>
          <form onSubmit={submit} className="mt-5">
            <label className="grid gap-1.5">
              <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink/60">Client ID</span>
              <input
                value={id}
                onChange={e => setId(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                placeholder="영문·숫자 32자"
                className={cn('border border-[var(--border-strong)] bg-ink/[0.05] px-3.5 py-2.5 font-mono text-[14px] text-ink outline-none transition-colors focus:border-accent', isSwiss ? 'rounded-[6px]' : 'rounded-xl')}
              />
            </label>
            {error && <p className={cn('mt-2.5 text-[13px] leading-relaxed', isSwiss ? 'text-[#c82d16]' : 'text-[#ff9d8a]')}>{error}</p>}
            {hasValidCid && (
              <div className={cn('mt-3.5 flex items-center justify-between gap-2.5 border border-[var(--border-subtle)] bg-ink/[0.04] px-3.5 py-2.5 text-[12.5px] text-ink/75', isSwiss ? 'rounded-[6px]' : 'rounded-xl')}>
                <span className="flex items-center gap-2"><Smartphone className="size-4 shrink-0 text-accent/80" />맥북·갤럭시 S24+에서 Client ID 자동 입력 링크</span>
                <button type="button" onClick={() => copy(shareUrl, 'link')} className={cn('shrink-0 border border-[var(--border-subtle)] bg-ink/[0.06] px-3 py-1 text-[12px] font-medium text-ink transition-colors hover:border-[var(--border-strong)]', isSwiss ? 'rounded-[5px]' : 'rounded-full')}>
                  {copied === 'link' ? '복사됨 ✓' : '링크 복사'}
                </button>
              </div>
            )}
            <div className="mt-6 flex items-center justify-end gap-4 sm:gap-5">
              {linked && <button type="button" onClick={disconnect} className="mr-auto text-[13px] text-ink/55 underline underline-offset-4 hover:text-ink">연결 해제</button>}
              <Dialog.Close className="text-[13.5px] text-ink/60 transition-colors hover:text-ink">닫기</Dialog.Close>
              <button type="submit" className={cn('bg-[#1DB954] px-5 py-2.5 text-[14px] font-semibold text-[#08120b] shadow-[0_8px_24px_-6px_rgb(29_185_84/0.55)] transition-[filter] hover:brightness-110', isSwiss ? 'rounded-[5px]' : 'rounded-full')}>Spotify로 이동해 연결</button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Local-only personal backup import/export so Phone, MacBook, and PC can restore the user's private library without publishing it to GitHub. */
export function PersonalDataDialog() {
  const open = useStore(s => s.dataOpen);
  const hasPersonal = useStore(s => s.hasPersonalData);
  const trackCount = useStore(s => s.tracks.length);
  const isSwiss = useStore(s => s.look === 'swiss');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (open) { setMsg(''); setErr(''); }
  }, [open]);

  const onFile = async (file: File) => {
    setBusy(true);
    setErr('');
    setMsg('백업 파일을 읽는 중…');
    try {
      const res = await importPersonalData(file);
      setMsg(`${res.tracksCount}곡${res.hasTaste ? ' · 취향 데이터' : ''}를 이 기기에 저장했습니다. 잠시 후 새로고침합니다…`);
      setTimeout(() => location.reload(), 650);
    } catch (e: any) {
      setErr(e?.message || '백업 파일을 읽지 못했습니다.');
      setMsg('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={v => useStore.setState({ dataOpen: v })}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-black/75" />
        <Dialog.Content className={cn('fixed left-1/2 top-1/2 z-[61] max-h-[90dvh] w-[min(32rem,calc(100vw-1.75rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto border border-[var(--border-strong)] bg-surface p-6 shadow-[0_40px_110px_rgb(0_0_0/0.45)] outline-none sm:p-7', isSwiss ? 'rounded-[6px]' : 'rounded-2xl')}>
          <div className="flex items-center justify-between gap-3">
            <Dialog.Title className={cn('type-display flex items-center gap-2 text-2xl', isSwiss ? 'text-ink' : 'text-accent')}>
              <HardDrive className="size-5 shrink-0" aria-hidden />내 데이터 동기화
            </Dialog.Title>
            <span
              className={cn(
                'inline-flex items-center gap-1.5 border px-2.5 py-0.5 text-[11.5px] font-semibold',
                isSwiss ? 'rounded-[4px]' : 'rounded-full',
                hasPersonal
                  ? (isSwiss ? 'border-[#15803d]/45 bg-[#15803d]/10 text-[#15803d]' : 'border-[#1DB954]/50 bg-[#1DB954]/15 text-[#4ade80]')
                  : 'border-[var(--border-subtle)] bg-ink/[0.04] text-[var(--muted)]',
              )}
            >
              {hasPersonal ? `내 데이터 적용 중 (${trackCount}곡)` : '공개 데모 모드'}
            </span>
          </div>

          <Dialog.Description className="mt-3 text-[13.5px] leading-relaxed text-[var(--muted)]">
            선택한 백업 파일(<code className="font-mono text-[12px] text-ink">hangok-my-data.json</code>)은 서버로 전송되지 않고 <b className="font-semibold text-ink">이 기기 브라우저에만</b> 저장됩니다. 휴대폰·맥북·PC에서 한 번씩 불러오거나 Spotify를 연결하면 내 보관함과 취향 통계를 그대로 쓸 수 있습니다.
          </Dialog.Description>

          <div className="mt-5 grid gap-2.5">
            <label
              className={cn(
                'flex cursor-pointer items-center justify-center gap-2 bg-accent px-4 py-2.5 text-[13.5px] font-semibold transition-[filter] hover:brightness-105',
                isSwiss ? 'rounded-[5px] text-white' : 'rounded-full text-room',
                busy && 'pointer-events-none opacity-60',
              )}
            >
              <Upload className="size-4" aria-hidden />
              <span>내 백업 파일 불러오기 (.json)</span>
              <input
                type="file"
                accept=".json,application/json"
                disabled={busy}
                className="sr-only"
                onChange={e => { const f = e.target.files?.[0]; if (f) void onFile(f); e.target.value = ''; }}
              />
            </label>

            <button
              type="button"
              disabled={busy}
              onClick={() => void exportPersonalData()}
              className={cn(
                'flex items-center justify-center gap-2 border border-[var(--border-strong)] bg-ink/[0.04] px-4 py-2.5 text-[13px] font-medium text-ink transition-colors hover:border-accent/55 hover:text-accent',
                isSwiss ? 'rounded-[5px]' : 'rounded-full',
              )}
            >
              <Download className="size-4" aria-hidden />
              현재 데이터 파일로 내보내기
            </button>

            {hasPersonal && (
              <button
                type="button"
                disabled={busy}
                onClick={() => clearPersonalData()}
                className={cn(
                  'mt-1 flex items-center justify-center gap-1.5 border border-[var(--border-subtle)] px-4 py-2 text-[12.5px] font-medium text-[var(--muted)] transition-colors hover:border-[#e14b32]/50 hover:text-[#e14b32]',
                  isSwiss ? 'rounded-[5px]' : 'rounded-full',
                )}
              >
                <Trash2 className="size-3.5" aria-hidden />
                이 기기에서 개인 데이터 지우기 (공개 데모로)
              </button>
            )}
          </div>

          {msg && <p role="status" className="mt-3 text-[12.5px] text-accent">{msg}</p>}
          {err && <p role="alert" className={cn('mt-3 text-[12.5px]', isSwiss ? 'text-[#c82d16]' : 'text-[#ff9d8a]')}>{err}</p>}

          <div className="mt-5 flex justify-end">
            <Dialog.Close className="text-[13px] text-[var(--muted)] transition-colors hover:text-ink">닫기</Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
