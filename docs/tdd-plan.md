# Allranks TDD 실행 계획

2026-12-19 · [기획서](tdd-proposal.md) · 작업 담당은 해당 변경을 수행하는 개발자 또는 에이전트다.

## 0. 준비 완료

- [x] Node v24.10.0에서 `node --test scripts/seo-snapshots.test.mts scripts/seo-recommendations.test.mts` 실행. 4건 통과, 실패 0건, 종료 코드 0.
- [x] AGENTS.md에 반복 적용할 개발 규칙을 추가하고 첫 검증 후보를 선정했다.

## 1. 실행 환경 통일

- [x] 사용자의 기획서대로 적용 요청에 따라 positions 반환값 검증을 진행했다. 범위와 한계는 기획서 표를 따른다.
- [x] Next.js 로컬 가이드와 기존 scripts/lib/ts-register.mjs를 확인한다. package.json의 test에 기존 두 파일을 포함하는 `node --import ./scripts/lib/ts-register.mjs --test "scripts/*.test.mts"`를 후보로 검증한다.
- [x] npm test에서 기존 4건이 빠짐없이 통과하고 작업 트리에 생성물 변경이 없는지 확인한다. 로더 충돌 시 기존 SEO 명령을 유지하고 순위 테스트만 로더와 함께 별도 실행한다.

## 2. 동점 순위 기준선

- [x] scripts/rank-positions.test.mts에 기획서의 첫 사례를 추가한다. `node --import ./scripts/lib/ts-register.mjs --test scripts/rank-positions.test.mts`로 반환된 코드별 순위를 확인한다.
- [x] 첫 사례 통과 후 두 번째 사례를 추가한다. 기존 코드에 인위적인 오류를 넣지 않는다. 두 사례를 각각 한 테스트로 두면 npm test에서 최소 6건이 실행되어야 한다.
- [x] npm run ranks:check로 실제 랭킹에 대한 기존 검사도 통과하는지 확인한다. 예상 밖의 실패는 원인과 요구사항을 확인한 뒤 별도 수정으로 다룬다.

## 3. 첫 실제 동작 변경 (후속 기능·버그 작업 시)

- [ ] 다음 기능 또는 버그의 요구사항과 예시 목록을 기록한다. 확인한 공개 인터페이스에서 예시 하나를 실행하고 기대값과 실제값의 차이를 기록한다.
- [ ] 최소 수정 후 같은 명령을 재실행한다. 전체 테스트 통과 후 리뷰에서 구조를 정리하고 다시 검사한다. 남은 예시는 하나씩 반복한다.
- [ ] 변경 기록에 테스트 이름, 수정 전 실패 이유, 수정 후 통과 건수, 관련 검사와 종료 코드를 남긴다. 기준선만 확보한 경우 이 단계는 미완료다.

## 4. CI 반영과 확대

- [x] scripts/seo-ci.sh와 .github/workflows/seo.yml의 테스트 실행 경로를 npm test로 통일하고 기존 검사 누락과 중복 호출을 확인한다. Python 감사 검사는 별도로 유지한다.
- [x] 로컬에서 공통 테스트 7건 통과, 실패 전파 확인, npm run lint 및 npm run seo:ci 종료 코드 0 확인.
- [ ] 푸시 후 해당 커밋의 GitHub Actions 결과를 확인한다.
- [ ] 첫 변경 리뷰에서 실행 시간, 누락된 사례, 반복 실패를 확인하고 다음 대상인 SEO 공개 범위 검증의 필요성을 판단한다. 실행 경로에 문제가 있으면 기존 두 SEO 테스트 명령을 복원하고 새 검사를 독립 실행한다.

## 도입 결과

- 동점 순위 기준선 3건(내림차순 2건, 오름차순 1건) 통과. 실제 랭킹 3,500개에서 순위 7,160건 재검산, 오류 0건. 기존 동작이 통과했으므로 실제 기능 변경 시 Red 단계부터 진행한다.
- npm test 7건 통과(약 1.7초), 실패 0건. npm run lint 및 npm run seo:ci 종료 코드 0. 전체 빌드와 로컬 프로덕션 SEO 응답 검증 통과. 임시 디렉터리의 실패 테스트에서 npm test 종료 코드 1 확인.
- 로컬과 GitHub Actions는 동일한 npm test 명령을 사용한다. 원격 CI 결과는 커밋 및 푸시 후 확인한다.
- Node의 MODULE_TYPELESS_PACKAGE_JSON 경고가 출력되지만 테스트와 빌드는 정상 종료했다.
- CI 첫 실행에서 추천 인덱스 생성 파일 누락으로 실패했다. npm pretest가 인덱스를 생성하도록 변경하고 로컬 SEO 스크립트의 중복 생성을 제거했다.
