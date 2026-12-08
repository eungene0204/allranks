# 비주얼 스토리텔링 2차 개선 — 요구사항 현황 (2026-12-08)

핵심은 Semantic Intelligence(숫자의 의미 이해) → Insight Intelligence(가치 있는 발견 선별) → Narrative Intelligence(이야기로 전달)다.
이 문서는 요구사항 §1~20을 코드 기준으로 분류하고, 이번에 한 일과 남은 일을 적는다. 상태: ✅ 구현 · 🚧 부분 · ⬜ 미구현.

## 시작 전 확인 (P0)

- 배포·로컬 일치: 작업 시작 시 `HEAD = origin/main = 980d8fd`, GitHub Production 배포 SHA도 `980d8fd`, 작업 트리 깨끗함.

## 요구사항별 상태

| § | 요구사항 | 이전 | 지금 | 근거 |
| --- | --- | --- | --- | --- |
| 2 | Semantic Data Classification | 🚧 정규식 `editorialProfile`만(빅맥=score, AI 투자=price로 오분류) | ✅ | `src/lib/semantics.ts` `classifySemantics`: 28개 의미 유형, 근거 점수·확신도, 속성 17종(stock/flow, 가산성, 비율, 유계, 의미 있는 0, 배수 허용, 방향, 통화 기준, 1인당, 기준 시점, 범위, 정의, 측정 명사…) |
| 3 | 잘못된 해석 방지 | 🚧 단위 정규식으로 배수·합계 금지 | ✅ | `analysisPolicy`(배수·합계 비중·중앙값·지역·가치 판단 허용 여부). 확신도 0.55 미만은 중립 문구·배수 금지. 검사: 유형별 금지 어휘, 인과 표현, 방향 모를 때 best/worst 금지 |
| 4 | Insight Extraction | 🚧 13종 | ✅ | `leader-share`(1위 단독 비중). 시계열: `convergence`/`divergence`(같은 국가 집합의 p90/p10 격차 변화 20% 이상), `turning-point`(중앙값의 내부 정점·저점, 양쪽 변화 5% 이상) — `src/lib/history-insights.ts`. 교차: `src/lib/cross-insights.ts`의 연관(association)·패턴 이탈국(pattern-breaker)·사분면 군집 |
| 5 | Insight Scoring | 🚧 종류 가중치 + 강도 | ✅ | 의미 유형별 친화도(`AFFINITY`: 가격→양 끝 격차, 투자·시가총액→1위 비중, 점수→지역 쏠림, 증감률→부호 분리). 신뢰성·비교 가능성은 가중치가 아니라 `analysisPolicy` 관문 |
| 6 | 헤드라인 | 🚧 "leads at", "listed total" 등 상투구 74.1% | ✅ | 의미 명사·가격 주어("A Big Mac costs…")·국가명 관사·"times as much". 상투구 0%, 같은 문장 틀 25% 초과 시 빌드 실패 |
| 7 | Narrative 구조 | 🚧 | ✅ | Hook→Hero→Context→Discovery→Analysis. Context에 "What it means"(Implication: 같은 행의 산술만 — 1위 단독 비중이 50%를 넘으면 "나머지 합보다 크다", 상위 3 집중이면 "나머지 N개가 남은 X%", 지역 쏠림이면 "지역 밖 최고는 #N") 추가. 역사적 맥락은 원자료 시계열에서만(수렴/발산·전환점·홈 Historical changes). 외부 문헌 기반 해석·원인 설명은 만들지 않는다 |
| 8 | Story / Explore 분리 | ⬜ | ✅ | 같은 URL 안 내비(Story · Explore the data · How it changed · Sources & methodology)와 구역 표지. 새 페이지 없음 |
| 9 | 중복 제거 | 🚧 | 🚧 | "1위≠최선"·"누락≠0" 반복 제거, 빈 상관 섹션 숨김, 와플 차트와 같은 큰 숫자 중복 제거, 해설 첫 문단의 빈말 제거. Top vs bottom 각주 등 일부 문구는 남음 |
| 10 | 의미 기반 추천 | ⬜ 같은 분류 + 제목 단어 | ✅(개념 관계) | `relationBetween`: 총량↔1인당, 가격↔소득·산출·물가, 시가총액↔GDP, 같은 산업의 다른 층, 인구↔밀도·증가율. 카드마다 이유 한 줄. 검색에 의미 기반 결과(`src/lib/semantic-search.ts`: 개념 사전 + TF-IDF 코사인, 일치 이유 표시) 추가. 임베딩 모델은 쓰지 않음 |
| 11 | Knowledge Graph | ⬜ | ✅(파일 산출물) | `src/lib/knowledge-graph.ts`: 노드(데이터셋·의미 유형·분류·출처·기간·단위·국가·테마)와 구조/개념/통계 간선. 통계 간선은 기간·공유 국가 수·ρ를 함께 저장. `npm run graph:export` → `reports/knowledge-graph.json`(편집 풀 348개, 노드 1,046, 간선 48,419; 파일에는 개념 간선과 |ρ|≥0.7 상관만). 그래프 DB는 쓰지 않음 |
| 12 | 지표 간 관계 분석 | ✅ Spearman, 기간·표본·커버리지 검증 | ✅ | 변경 없음(빈 결과면 섹션을 숨기도록만 바꿈) |
| 13 | Theme Series 보고서화 | 🚧 링크 묶음 + 소개 | ✅ | 테마마다 핵심 질문(`question`) → 핵심 발견 3개(장별 최고 발견, 종류 중복 없이) → 함께 읽기(테마 안 교차 연관) → 장(Chapters) → 출처·한계. 페이지 내 내비 |
| 14 | 홈 편집 콘텐츠 | 🚧 | ✅ | 기존 Today’s chart·Theme series·Key rankings·Latest·Popular·Columns에 더해 Latest discoveries(올해 최신 랭킹의 헤드라인 외 발견, 20개 이상 목록), Read together(연관 3, 사분면 미니 차트), Unexpected rankings(패턴 이탈국 3), Historical changes(인기 랭킹의 원자료 연간 시계열, Suspense 스트리밍) |
| 15 | Daily Chart 품질 | ✅ 5종 비율 | ✅ | 헤드라인이 새 엔진을 따름 |
| 16 | 디자인·타이포 | 🚧 | 🚧 | 구역 표지·내비 스타일만 추가 |
| 17 | 자동화 아키텍처 | 🚧 | ✅(실행 미검증) | 결정론 단계(분류 → 프로파일 → 추출 → 정책 → 점수 → 헤드라인) 뒤에 선택적 LLM 단계 `npm run editorial:llm`(`scripts/llm-editorial.mts`, claude-opus-5-5, 구조화 출력). LLM은 계산된 사실만 받아 문장을 평가·다듬고, `src/lib/headline-polish.ts`가 숫자·이름 동일, 인과·가치 어휘 없음, 길이 제한을 검사해 통과분만 `data/editorial/headline-polish.json`에 저장(`--apply`). 사이트는 엔진 원문이 그대로일 때만 적용 |
| 18 | 자동 품질 평가 | 🚧 수치 재계산 | ✅(결정론) · LLM 평가 스크립트(실행 미검증) | `insights:check`에 의미 회귀 세트(28개), 유형별 어휘, 상투구, 인과, 가치 판단, 문장 틀 반복률, 추천 관계, 교차 인사이트(ρ·n 독자 재계산, 연도 차·비율 관문·반분 안정성·인과 어휘), 수렴·전환점 합성 데이터 검사. LLM 평가는 ⬜ |

## 전후 비교 (대표 데이터셋)

| 데이터 | 이전 헤드라인 | 이후 헤드라인 |
| --- | --- | --- |
| 빅맥(가격) | At $9.04, Switzerland is 3.8× Indonesia’s $2.38, the lowest of 53 countries and territories | A Big Mac costs 3.8 times as much in Switzerland as in Indonesia |
| AI 민간 투자 | The top 3 hold 79% of the listed total, led by United States | The United States accounts for 70% of recorded private AI investment |
| 주식시장(시가총액) | The top 3 hold 69% of the listed total, led by United States | The United States, China and India account for 69% of recorded stock market value |
| 명목 GDP | The top 3 hold 48% of the listed total, led by United States | The United States, China and Germany account for 48% of recorded nominal GDP |
| 인플레이션 | Iran is highest at 42.2%, while 12 of 168 … are below zero | 12 of 168 countries and territories recorded negative inflation, while Iran is highest at 42.2% |
| 행복(점수) | Europe holds 8 of the top 10 spots; Finland leads at 7.76 | Eight of the 10 countries with the highest life-evaluation score are in Europe, led by Finland (7.76) |
| 총기 살인율(빈도) | The Americas hold all of the top 10 spots; … leads at 57.7 | The 10 countries with the highest gun homicide rate are all in the Americas, led by Saint Kitts and Nevis (57.7) |
| 최고층 건물 | China has 5 of the 10 entries; Burj Khalifa — Dubai leads | 5 of the 10 entries are in China; first place goes to Burj Khalifa — Dubai |

전체 공개 랭킹 3,476개: 헤드라인 상투구 비율 74.1% → 0%. 의미 분류 확신 3,120개, 저확신 356개(중립 문구).

### 교차 데이터 인사이트 관문 (`src/lib/cross-insights.ts`)

- 기준 연도 차 1년 이하, 공유 국가 40개 이상이며 각 목록의 50% 이상.
- 두 지표 모두 비율·점수·1인당 값이어야 한다(총량끼리는 나라 크기를 잴 뿐).
- 같은 측정의 다른 보기(1인당 관계), 제목 주제어 공유, 같은 출처의 합성지수 구성요소, 알려진 정의 중복(GII↔ICT 서비스 수출, 인적자본↔기대수명)은 제외한다. |ρ| ≥ 0.97은 사실상 같은 순서라 제외한다.
- 짝수·홀수 번째 국가로 나눈 두 절반 모두에서 부호가 같고 |ρ| ≥ 0.4여야 한다.
- 소득과 연동된 지표(1인당 GDP·가계 지출)와의 연관은 당연한 결과라 점수를 0.85배로 낮춘다.
- 문장은 "tend to have"로 연관만 말한다. 인과·가치 판단 어휘는 검사에서 실패한다.
- 결과: 편집 풀 96개 랭킹에서 185건(이 중 패턴 이탈 63건).

## 결정: 의미 검색에 임베딩을 쓰지 않는다

- 사이트는 정적 빌드와 서버 컴포넌트로 동작하고, 런타임 모델 서버·벡터 DB가 없다.
- 개념 사전 + TF-IDF는 결과마다 일치 이유("About prices and the cost of living")를 보일 수 있어 설명 가능성 요구에 맞다.
- 대표 질의(생활비, 부유한 나라, AI 칩, 안전, 고령화)에서 의도한 랭킹이 상위에 나온다. 사전에 없는 개념이 늘어나면 `CONCEPTS`에 추가한다. 빌드 시 임베딩을 미리 계산하는 방식은 검색 실패 사례가 쌓이면 다시 검토한다.

## 남은 일

1. `npm run editorial:llm`은 이 환경에 Claude API 인증이 없어 실제 호출을 검증하지 못했다(인증 없음 → 종료 코드 2 처리만 확인). `ant auth login` 후 `--limit 10`으로 결과와 거절 사유를 확인하고, 통과분을 `--apply`로 저장할지 편집자가 판단한다.
2. 외부 문헌 근거가 필요한 해석(원인·정책 맥락)은 만들지 않는다. 필요하면 출처 검증 절차(`allranks-verify-publish`)와 같은 수준의 편집 검토를 거친 수동 문단으로만 넣는다.
3. 저확신 분류 4개는 p-value 지표로 의도된 중립 처리다. 측정명이 없는 헤드라인은 298개 → 37개(최상급 제목이라 측정명으로 쓸 수 없는 목록).
