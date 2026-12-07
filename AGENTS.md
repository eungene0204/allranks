<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## 작업 완료 후 문서 업데이트

모든 작업이 끝나면 완료 보고 전에 다음 문서를 확인하고, 작업 내용을 반영하여 최신 상태로 업데이트한다.

- `software_architecture.md`: 구조, 구성 요소 및 기술 설계 변경 사항
- `srs.md`: 요구사항, 동작 및 구현 상태 변경 사항
- `project_plan.md`: 작업 진행 상태, 완료 내역 및 후속 계획

## 랭킹 검증 및 게시 책임

- 랭킹 신규 작성·갱신 시 `/Users/eugene/.codex/skills/allranks-verify-publish/SKILL.md` 스킬을 읽고 적용한다.
- `verified:false`인 자료는 절대 게시하지 않는다. 수동·에이전트 자료는 어시스턴트가 직접 출처를 대조하고 `verified:true`로 확정한 뒤 공개한다. 검증은 작업 중 바로 수행하며 사용자에게 넘기지 않는다.

- 랭킹을 만들거나 수정한 Codex/AllRanks 어시스턴트가 검증 책임자다. 사용자에게 검증을 맡기거나 검증 주체를 묻지 않는다.
- `verified: true`로 저장하기 전에 링크된 원출처를 직접 열어 각 제품명·선정 근거·순서·판/연도를 확인하고, 출처가 뒷받침하지 않는 제품이나 수치 점수를 추가하지 않는다.
- 출처가 부문별 추천만 제공해 직접 비교가 불가능하면 그 한계를 데이터 설명과 화면 문구에 밝힌다. 충분히 확인하지 못한 목록은 비공개 초안(`verified:false`)으로 남기고, 확인 가능한 대체 출처를 조사한다.

## Gotchas

- 2026-11-27 | 실패 원인: zsh에서 페이지 번호가 있는 URL을 따옴표 없이 전달해 curl이 실행되지 않음 → 재발 방지: 쿼리가 있는 URL은 따옴표로 감싸고 응답 본문에서 canonical을 확인한다. `/category/economy?page=2`의 canonical을 재검증함.
- 2026-11-27 | 실패 원인: Turbopack 임시 빌드의 node_modules를 작업 폴더 밖에 연결해 next/package.json을 해석하지 못함 → 재발 방지: 임시 빌드 폴더에 의존성을 복사하거나 설치하고 빌드 종료 코드와 BUILD_ID를 확인한다. 임시 폴더 프로덕션 빌드 성공을 확인함.
- 2026-11-27 | 실패 원인: canonical 검사를 문자열 일치로 강화하면서 루트 URL의 동등한 슬래시 표기를 실패로 처리함 → 재발 방지: canonical 중복과 head 위치를 각각 검사하고 URL 식별자는 URL 파서로 정규화해 비교한다. 홈 canonical과 사이트맵 순회 재검증을 통과함.

- 2026-11-27 | 실패 원인: 별도 작업 트리에서 컬럼을 배포한 뒤 사용자의 기존 개발 서버에 반영됐는지 확인하지 않아 홈 컬럼이 누락되고 /columns가 404로 응답함 → 재발 방지: 별도 작업 트리에서 UI를 배포할 때 기존 변경을 보존하며 사용자 체크아웃에 해당 변경을 적용하고 운영 주소와 기존 개발 서버의 홈·신규 경로를 모두 확인한다. localhost:3100과 운영에서 홈과 컬럼 목록·상세를 확인함.

- 2026-11-27 | 실패 원인: 컬럼 최초 검증에서 HTML 노출만 확인해 카드 한 장이 빈 그리드 열 때문에 좁아지는 문제를 놓침 → 재발 방지: 카드 목록의 첫 배포에서 카드 한 장과 여러 장을 데스크톱·모바일 브라우저에서 렌더링하고 카드 폭을 컨테이너 폭과 대조한다. 홈과 아카이브에서 한 장이 전체 폭을 사용함을 확인함.

- 2026-11-27 | 실패 원인: 실행 중인 Next.js 개발 서버에 컬럼 JSON만 추가하면 상세 정적 경로가 바로 갱신된다고 가정해 목록에 보이는 새 글의 상세가 404를 반환함 → 재발 방지: 새 컬럼을 추가할 때 기존 개발 서버에서 상세 주소를 직접 확인한다. 목록에는 보이지만 상세가 404이면 상세 라우트 파일의 변경 시각을 갱신해 정적 경로를 다시 계산하고, 목록·상세·RSS·사이트맵을 재검증한다. 갱신 후 두 글 모두 HTTP 200을 확인함.

- 2026-11-28 | 실패 원인: 운영 HTML의 html 태그에서 lang이 첫 번째 속성이라고 가정해 Vercel의 data-dpl-id가 추가된 응답을 실패로 처리함 → 재발 방지: html 태그 범위에서 속성 순서와 무관하게 lang 값을 검사하고 공개 도메인에서 회귀 검사를 실행한다. 수정 후 운영 HTTP 회귀 검사 352건을 통과함.

- 2026-11-29 | 실패 원인: 지구본 드래그 검사에서 국기 링크를 누르는 좌표나 스크롤이 안정되기 전의 좌표를 사용해 회전이 시작되지 않음 → 재발 방지: 스크롤 정지 후 `elementFromPoint`로 캔버스 배경 좌표를 잡고 실제 입력 대상과 재그리기 횟수를 확인한 뒤 프레임 간격을 비교한다. 마우스·터치 드래그를 재검증함.

- 2026-11-29 | 실패 원인: `/llms.txt`의 대표 랭킹 ID를 공개 목록에서 확인하지 않아 링크 하나가 빠짐 → 재발 방지: 대표 ID를 공개 사이트맵과 대조하고 HTTP 검사에서 링크 수와 사이트맵 등록을 검증한다. 교체한 상세의 개발 서버 HTTP 200과 빌드의 대표 링크 7개를 확인함.
