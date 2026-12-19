<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## 작업 완료 후 문서 업데이트

완료 전 `software_architecture.md`(설계), `srs.md`(요구사항·동작), `project_plan.md`(진행·계획)를 확인하고 관련 변경을 반영한다.

## 랭킹 검증 및 게시 책임

- 랭킹 작성·갱신 시 `/Users/eugene/.codex/skills/allranks-verify-publish/SKILL.md` 적용. 담당 어시스턴트가 직접 원출처를 열어 항목명·근거·순서·판/연도를 대조하고 검증한다. 출처에 없는 항목·수치 추가 금지. 부문별 추천의 비교 한계는 설명과 화면에 표시한다.
- 검증 완료 후 `verified:true`로 저장해 게시한다. 검증 불충분 시 `verified:false`인 비공개 초안으로 남기고 대체 출처를 조사한다. 검증 책임은 담당 어시스턴트에게 있다.

## Gotchas

- [작업별 규칙·상세 이력](docs/gotchas-history.md)은 관련 작업에서만 참조한다(랭킹·컬럼·원문 검증, 추천·디자인, 격리 빌드·배포, SEO·RSS·CI).
- 데이터 갱신은 스키마·원출처·렌더링 행을 대조하고 `npm run data:validate` 오류 0건 확인. 배포 작업은 실제 대상 체크아웃·서버 및 운영 응답을 확인한다. 페이지·메타·피드·사이트맵 변경은 푸시 전 `npm run seo:ci`, 푸시 후 해당 커밋 CI 성공 확인.
