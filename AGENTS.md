# 프로젝트 작업 지침 (`my-music-site` / 한 곡)

## 필수 검증 및 레퍼런스 준수 규칙
- UI, 애니메이션, 시각 효과를 구현·수정할 때는 빌드나 단위 테스트 결과만으로 완료 보고하지 않는다. 반드시 실제 브라우저(Playwright 등)로 실행해 여러 시점의 스크린샷을 캡처하고 직접 눈으로 확인한 뒤 완료한다.
- 사용자가 레퍼런스 링크를 제공하면 코드 작성 전에 반드시 브라우저로 해당 페이지를 직접 열어 실제 형태·두께·크기·비율·색상·움직임을 확인한다. 추측으로 구현하지 않는다.
- 사용자가 지정한 레퍼런스의 시각적 형태·구조·색감을 임의로 변형하거나 재해석하지 않는다. 조정이 필요하면 먼저 질문한다.

## 개발 · 빌드 · 로컬 서버
- 프런트엔드 빌드: `C:\Users\kdhc6\my-music-site\app`에서 `npm run build` (`clean.mjs` → `tsc --noEmit` → `vite build`, 루트 `index.html` 및 `assets/` 갱신)
- 단위 테스트: `C:\Users\kdhc6\my-music-site\app`에서 `node --experimental-strip-types --test discovery.test.mjs`
- 로컬 서버: `http://127.0.0.1:8765/` (`start.bat` 기준, Spotify OAuth 호환을 위해 `localhost`가 아닌 `127.0.0.1` 사용)
- 배포 캐시: 소스 변경 후 빌드 시 `sw.js`의 `SHELL` 버전을 함께 올린다.

## 디자인 시스템 & 성능 불변 규칙
- 3개 테마(`kissa` 재즈 킷사 / `swiss` 스위스 갤러리 / `cinema` 시네마 오로라)는 `data-look` CSS 토큰(`--room`, `--surface`, `--surface-2`, `--ink`, `--ui-accent`, `--border-subtle`, `--radius-card`)을 통해 모든 탭(`발견`·`보관함`·`검색`·`턴테이블`)과 공용 바(`TopBar`·`Deck`·`ListPanel`)에 일관되게 적용한다. Tailwind `dark:` 대신 `data-look` 토큰 또는 `look === 'swiss'` 분기를 사용한다.
- R3F 3D WebGL 캔버스 위 요소에는 `backdrop-blur`를 올리지 않으며, 풀뷰포트 CSS blur/SVG noise 오버레이를 금지한다(Windows WebGL 프레임 드랍 방지).
- `EmbedDock`은 단일 DOM 인스턴스로만 마운트한다.
