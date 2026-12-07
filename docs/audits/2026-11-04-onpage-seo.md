# 온페이지 SEO 진단 — 2026-11-04

대상: https://allranks.world 운영 HTML과 로컬 구현. 코드 수정·배포 없음. 운영과 로컬의 기존 미커밋 변경을 구분한다.

## 확인 결과

기존 seo-check 운영 검사 통과. 상세 135개 행 전부 HTML 제공, canonical·OG·RSS·Dataset·BreadcrumbList, 국가/카테고리 페이지네이션 및 404 확인. 미공개 데이터 검사 대상은 0개이므로 비공개 차단의 운영 증명으로 해석하지 않는다. 사이트맵 3,678 URL. 대표 응답에서 잘못된 noindex 헤더 없음.

## 우선순위

1. 높음: 결과 없는 /search?q=zzzznonexistent123 도 200, index/follow, 자기 canonical. 무제한 검색어 URL의 색인 가치를 정하고 빈 결과 및 임의 검색어의 noindex 정책을 검토한다. 검색 결과 전체를 일괄 차단할지는 유입 자료로 결정한다. scripts/seo-check.mts도 현재 검색 색인을 강제한다.
2. 중간: 운영 상세 H1 두 개(Ranking 및 지표명), 국가도 두 개(Country rankings 및 India). 단일 H1 자체가 순위 요건은 아니지만 페이지 주제를 명확히 할 필요가 있다. 로컬 상세 코드와 운영 출력이 달라 배포 버전을 먼저 대조한다.
3. 중간: 상세 핵심 요약이 시각화·전체 표 뒤에 위치. 제목 바로 아래 기준연도·단위·핵심 결과·범위 및 출처 요약을 배치하면 이해가 빨라진다.
4. 중간: 홈 H1은 No country tops everything., title은 World rankings. 서비스 소개는 있으나 국가 순위 비교라는 주제를 H1/리드에서 더 직접 설명할 수 있다. 브랜드가 홈 title에 보이지 않는 점도 점검한다.
5. 중간: 상세 예시 제목 Ability to track and trace consignments, rank (1=highest performer) (2023) – AllRanks 는 길고 전문적. 사용자 표현을 먼저 쓰고 원 지표명은 본문에 유지하는 편집을 검토한다. 글자 수만으로 잘림이나 순위 하락을 단정하지 않는다.
6. 중간: Dataset creator가 AllRanks로 선언되고 원 제공자는 isBasedOn/citation에 있다. 재가공 데이터와 원 데이터의 작성 주체가 정확히 표현되는지 지표별 점검이 필요하다. Article에 datePublished/dateModified 없음. 확인 가능한 실제 시점만 추가해야 한다.
7. 관찰: 홈 HTML 566,135바이트, 상세 170,613바이트, India 검색 353,886바이트(압축 해제 크기). 성능 위험 후보이며 실측 Core Web Vitals 실패를 의미하지 않는다.
8. 관찰: 해설 생성 템플릿이 공통 문장을 많이 공유한다. 지표별 정의와 한계가 있지만 전수 유사도·검색 의도 충족 여부는 별도 표본 확장이 필요하다.

## 레인별 상태

SEO: 기본 양호, 검색 URL 정책 개선 필요.
AEO: 홈 FAQ와 상세 요약 존재, 상세 직답 위치 개선 필요.
GEO: 출처·방법론 존재, 데이터 작성 주체 표현 재검토.
LLMO: llms.txt 제공, 실제 AI 인용 성과 미측정.
NEO: robots/sitemap 제공, 네이버 등록·수집 여부 미확인.
콘텐츠 운영: guides/RSS 존재, 검색 질의별 콘텐츠 공백·발행 성과 미측정.

## 범위와 후속 측정

이번 진단은 대표 HTML 및 코드 검사다. 화면 렌더링, 모바일 사용성, Lighthouse/CrUX, 구조화 데이터 외부 validator, GSC/서치어드바이저 실제 색인은 확인하지 않았다. 순위 데이터와 출처 사실 검증을 새로 수행한 작업이 아니다. 변경 시 같은 응답 검사를 재실행하고 배포 14일 뒤 검색 URL 색인, 노출·클릭·CTR을 기준선과 비교한다.

참고: https://developers.google.com/crawling/docs/faceted-navigation (임의 매개변수 URL의 크롤링 비용 관련 공식 지침; 내부 검색에 대한 적용은 진단상 유추).


## 2026-11-04 온페이지 개선 구현

완료: 내부 검색은 noindex/follow(크롤링 허용 유지), 로딩 UI의 H1 제거, 홈 주제와 브랜드 제목 명확화, 상세 요약/기준/출처를 표 위로 이동, 저장된 short 제목 우선 및 설명용 지표 접미사 정리, Dataset creator를 원 제공자로 표시하고 실제 updatedAt을 dateModified로 제공했다. Article 발행일은 근거가 없어 생성하지 않았다. 해설 lead는 실제 데이터에서 산출한 관측 결과로 시작한다. 홈 지도 110m 지형을 동적 청크로 분리하고 lead preview에서 사용하지 않는 필드를 제거했다. 공유 제목의 브랜드 중복도 방지한다.

검증: 프로덕션 빌드(Next.js 보안 알림 이후 재실행) 및 타입 검사 성공. 로컬 프로덕션 seo-check 통과, 대표 4종 H1=1, 빈 검색 noindex, 표 앞 요약, Dataset creator/dateModified 검사 통과. 증빙은 docs/audits/2026-11-04-onpage-after.json 및 onpage-assertions.json. 홈 HTML 610,134바이트로 이전 운영 566,135바이트보다 크다. 기존 미배포 작업이 포함된 로컬과 운영의 비교이므로 이번 변경의 순수 증감으로 해석하지 않으며 응답 크기 개선 완료를 주장하지 않는다. 추가 분리/압축 및 모바일/CrUX 실측 필요. Next.js 16.4.0 보안 업데이트 권고가 발생했다.

상태: 로컬 구현 완료, 운영 미배포. 랭킹 원장/검증 플래그를 이번 작업에서 변경하지 않음. 날짜가 확인되지 않은 Article 발행일은 미기입. GSC/네이버 계정 지표·외부 구조화 데이터 검사·모바일 화면 검증은 미수행. 배포일+14일(11월 4일 배포 시 11월 18일)에 색인 검색 URL 수, 노출/클릭/CTR과 실사용 성능을 비교한다.
