# AllRanks 디자인 시스템

> 마지막 업데이트: 2026-12-11 · 토큰: [`src/app/tokens.css`](../src/app/tokens.css) · 라이브 카탈로그: `/design-system` (개발 서버 또는 `?key=STUDIO_KEY`) · 검사: `npm run design:check`
> 이미지·임베드·OG 그래픽 규칙은 [`brand-style-guide.md`](brand-style-guide.md)(`src/lib/brand.ts`)가 담당한다. 이 문서는 웹 화면(HTML/CSS)을 다룬다.

## 1. 구조

| 층 | 위치 | 규칙 |
| --- | --- | --- |
| 토큰 | `src/app/tokens.css` | 원시 디자인 값(색·글자 크기·간격·반경·그림자·모션·레이어)은 **이 파일에만** 둔다. 라이트는 `:root`, 다크는 `:root[data-theme="dark"]`에서 같은 이름을 덮어쓴다. |
| 프리미티브 | `src/app/globals.css` 상단 "Primitives" | `.btn`·`.eyebrow`·`.panel`·`.num`·`.visually-hidden` 등 어디서나 조합하는 최소 단위 |
| 컴포넌트 | `src/components/*.tsx` + `globals.css`의 해당 블록 | 반복되는 UI는 컴포넌트(예: `RankBadge`, `FreshnessBadge`)로 만들고 스타일은 토큰만 쓴다 |
| 카탈로그 | `src/app/design-system/page.tsx` | `tokens.css`를 직접 읽어 렌더링하므로 문서와 실제 값이 어긋나지 않는다. 테마 토글로 다크 모드를 확인한다 |
| 가드 | `scripts/design-check.mts` + `scripts/design-baseline.json` | `prebuild`에서 실행. 새 원시 값이 생기면 빌드 실패 |

## 2. 토큰 사용 규칙

- **색**: 화면에는 강조색 하나(`--accent` 계열)와 무채색만 쓴다. 채워진 버튼은 `--accent-solid` + `--on-accent`(대비 AA), 강조 글자는 `--accent-ink`. 메달색(`--gold/--silver/--bronze`)은 순위 배지 1~3위에만, 차트에는 쓰지 않는다.
- **차트 색 역할**: `--chart-focus`(헤드라인이 가리키는 항목) · `--chart-context`(나머지 회색) · `--chart-neg`(0 미만) · `--chart-annotation` · `--chart-grid`. 색은 의미를 나타내며 순위의 좋고 나쁨을 나타내지 않는다(순위에 초록/빨강 금지). 세부는 `ranking-viz`, `visual-storytelling` 스킬.
- **글자 크기**: `--fs-2xs`(11) · `xs`(12) · `sm`(13) · `md`(14) · `dek`(15) · `base`(16) · `read`(17) · `lg`(18) · `xl`(20) · `2xl`(22) · `3xl`(26) · `4xl`(28) · `5xl`(36) · `6xl`(44). 유동 크기는 `--type-display`(페이지 제목), `--type-figure`(큰 숫자). 사이 값을 새로 만들지 말고 가까운 단계를 고른다.
- **굵기**: 400 본문 · 600 이름·값·UI · 700 라벨·강조 · 800 헤드라인·큰 숫자. (500·650은 기존 부채)
- **서체**: 데이터·UI는 `--font-sans`, 세리프(`--font-serif`)는 편집 헤드라인·인용·질문에만.
- **간격**: 4px 그리드 `--space-1`(4) ~ `--space-8`(64). `gap`은 토큰으로 쓰고, padding/margin도 새 코드에서는 토큰을 우선한다.
- **반경**: `--radius-mark`(3, 차트 막대) · `xs`(4) · `sm`(6, 버튼·툴팁) · `md`(8, 아이콘 버튼·팝오버) · `lg`(10) · `xl`(12, 검색창) · `--radius`(14, 카드 기본) · `--radius-pill`. `0`과 `50%`(원)는 언제나 허용.
- **그림자**: 카드 `--shadow`(다크에서는 없음), 떠 있는 요소 `--shadow-pop`.
- **모션**: `--dur-fast`(.15s 호버) · `--dur-base`(.3s 상태 전환) · `--ease-out`. `prefers-reduced-motion`에서 끈다.
- **레이어**: `--z-raised`(카드 안 오버레이) · `--z-sticky`(헤더) · `--z-dropdown` · `--z-popover` · `--z-skip`. 3 이하의 국소 z-index는 숫자로 써도 된다.
- **브레이크포인트**: 640px(폰), 900px(태블릿) 두 개. CSS 변수는 미디어 쿼리에 쓸 수 없어 숫자로 쓰되 이 둘만 쓴다.
- **포커스**: 상호작용 요소는 `outline: 2px solid var(--accent); outline-offset: 2px`(`.btn`, `.focus-ring`이 제공).

## 3. 컴포넌트 카탈로그

| 이름 | 클래스 / 컴포넌트 | 쓰임 |
| --- | --- | --- |
| 버튼 | `.btn` + `.btn-primary` / `.btn-ghost` / `.btn-sm` | 모든 새 버튼·버튼형 링크. 주 행동은 페이지당 하나만 `.btn-primary` |
| 탭·필터 | `.tab`, `.tab.on`, `.tab-group` | 같은 목록의 보기 전환 |
| 칩 | `.chip`, `a.chip`, `.chip-warn` | 메타 정보, 경고(미검증 등) |
| 태그 | `.tag` | 카드 상단 카테고리(강조색 대문자) |
| 아이브로 | `.eyebrow` | 섹션·페이지 제목 위 작은 라벨 |
| 순위 배지 | `RankBadge` (`.rk`, `.r1~.r3`) | 순위 숫자. 1~3위만 메달색 |
| 신선도 배지 | `FreshnessBadge` | 데이터 기준 연도 |
| 카드 | `.card`, `.card.card-row` (`RankingCard`) | 랭킹·스토리 목록 항목. 호버 시 테두리 강조 |
| 핵심 수치 | `.keystat`, `.ks-label`, `.ks-rank` | 국가 페이지 등 헤드라인 수치 |
| 패널 | `.panel` | 호버 없는 그룹 상자 |
| 페이지 머리 | `.page-head` (+ `Breadcrumbs`) | 모든 상세 페이지 상단 |
| 섹션 제목 | `h2.section` | 페이지 안 구획 |
| 숫자 | `.num` | 표·목록의 자릿수 정렬(`tabular-nums`) |

새 패턴이 두 곳 이상에서 반복되면 이 표에 추가하고 카탈로그 페이지에 예시를 넣는다.

## 4. 변경 절차

1. 필요한 값이 토큰에 있으면 그대로 쓴다. 없으면 `tokens.css`에 역할 이름(`--fs-dek`처럼 용도)으로 추가하고 주석을 단 뒤 이 문서 §2에 적는다. 라이트·다크 둘 다 확인한다.
2. `npm run design:check` — 새 원시 값이 있으면 실패하며 위치를 출력한다. `--list`로 기존 부채 전체를 본다.
3. 부채를 줄였으면 `npm run design:check -- --write-baseline`으로 상한을 낮춘다. 상한을 올리는 것은 금지.
4. 화면 변경은 `/design-system`과 실제 페이지를 라이트·다크, 데스크톱·모바일에서 스크린샷으로 확인한다.
5. 브랜드 강조색을 바꾸면 `src/lib/brand.ts`의 `BRAND.accent`도 맞춘다(검사의 `brand` 규칙).

## 5. 남은 부채 (2026-12-11 기준선)

`scripts/design-baseline.json`: 색 12 · 글자 크기 17 · 반경 9 · 굵기 12 · z-index 3 · 미디어 쿼리 13. 주요 항목은 off-scale 글자 크기(19·21·24·30·32·34·48·56·12.5·13.5px), 500/650 굵기, 600·620·720·760·800·860·960px 브레이크포인트, `.theme-flip`의 지역 색, `.card-cover-empty` 배경. 시각 변화가 따르므로 화면 확인과 함께 조금씩 줄인다. 이미지 라우트(`share/route.tsx` 등)의 하드코딩 색은 `BRAND` 상수로 옮길 대상이다.
