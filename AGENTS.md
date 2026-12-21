<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## 작업 완료 후 문서 업데이트

완료 전 `software_architecture.md`(설계), `srs.md`(요구사항·동작), `project_plan.md`(진행·계획)를 확인하고 관련 변경을 반영한다.

## 작업 완료 후 자동 커밋

- 모든 작업은 요청된 변경과 관련 문서 업데이트 및 검증을 마친 후, 별도의 사용자 요청이나 확인 없이 자동으로 Git 커밋한다.
- `git status`, `git diff`, `git diff --cached`로 변경 범위를 확인하고 이번 작업에 해당하는 변경분만 스테이징한다. 기존 사용자 변경 및 다른 작업의 변경분은 보존한다.
- `git diff --cached --check`와 관련 검증의 성공을 확인한 뒤 커밋하고, 완료 보고에 커밋 해시와 검증 결과를 명시한다. 커밋할 변경이 없으면 생략한다.
- 푸시와 배포는 사용자 요청 또는 해당 작업의 기존 게시 절차에 따라 수행한다.

## 랭킹 검증 및 게시 책임

- 랭킹 작성·갱신 시 `/Users/eugene/.codex/skills/allranks-verify-publish/SKILL.md` 적용. 담당 어시스턴트가 직접 원출처를 열어 항목명·근거·순서·판/연도를 대조하고 검증한다. 출처에 없는 항목·수치 추가 금지. 부문별 추천의 비교 한계는 설명과 화면에 표시한다.
- 검증 완료 후 `verified:true`로 저장해 게시한다. 검증 불충분 시 `verified:false`인 비공개 초안으로 남기고 대체 출처를 조사한다. 검증 책임은 담당 어시스턴트에게 있다.

## Gotchas

- [작업별 규칙·상세 이력](docs/gotchas-history.md)은 관련 작업에서만 참조한다(랭킹·컬럼·원문 검증, 추천·디자인, 격리 빌드·배포, SEO·RSS·CI).
- 데이터 갱신은 스키마·원출처·렌더링 행을 대조하고 `npm run data:validate` 오류 0건 확인. 배포 작업은 실제 대상 체크아웃·서버 및 운영 응답을 확인한다. 페이지·메타·피드·사이트맵 변경은 푸시 전 `npm run seo:ci`, 푸시 후 해당 커밋 CI 성공 확인.

## 테스트 주도 개발(TDD)

- 기능 추가와 버그 수정은 [TDD 기획서](docs/tdd-proposal.md)와 [실행 계획](docs/tdd-plan.md)을 따른다. 문서·데이터만 바꾸면 해당 검증을 수행한다. 순수 리팩터링은 기존 동작의 통과 기준부터 확보한다.
- 요구사항을 예시 목록으로 정리하고 사용자가 승인한 작업 범위의 공개 인터페이스에서 한 번에 한 동작만 테스트한다. 기대값은 명세나 독립적인 계산에서 얻는다. 내부 호출 순서와 비공개 구현에 의존하지 않는다.
- **Red** — 구현 전에 테스트 하나를 실행해 의도한 이유로 실패하는지 확인한다. 환경 오류는 먼저 해결한다. 이미 통과하면 기존 동작으로 기록하고 재현 조건을 확인한다.
- **Green** — 해당 테스트를 통과시키는 최소 변경 후 같은 명령과 관련 회귀 검사를 실행한다. 일반화가 필요하면 다른 예시로 다음 회차를 시작한다.
- **Refactor** — 통과 상태에서 별도 리뷰로 구조를 개선하고 다시 검사한다. 완료 보고에 실패 이유, 검증 명령과 결과를 남긴다. 기존 원출처·데이터·SEO 검증은 유지한다.
- 테스트는 `scripts/*.test.mts`에 Node 내장 `node:test`와 `node:assert/strict`로 작성한다. 전체 회귀 검사는 `npm test`, 단일 파일 검사는 `node --import ./scripts/lib/ts-register.mjs --test scripts/<파일>.test.mts`를 사용한다. 외부 API·시간 등 외부 의존성만 필요한 경우 대체하고 고정 입력을 사용한다. CI는 `npm test` 실패 시 후속 빌드를 중단한다.
