# Daily Chart 자동화

> 마지막 업데이트: 2026-12-07 · 기획서: [`media-plan.md`](media-plan.md) · 스타일: [`brand-style-guide.md`](brand-style-guide.md)

사람의 판단 없이 매일 그래픽 1편을 고르고, 그리고, 게시한다.

## 흐름

1. **선택** — 자정 작업(`world.allranks.daily-local-deploy`)이 `ALLRANKS_DAILY_CHART=1`로 빌드한다. prebuild의 `node scripts/daily-chart.mts --prebuild`가 한국 날짜의 `data/charts/YYYY-MM-DD.json`이 없으면 만든다. 로컬·Vercel 빌드는 변수가 없으므로 기존 기록만 검사한다.
2. **그리기** — 저장하는 것은 랭킹 ID와 템플릿뿐이다. 헤드라인과 카드는 `src/lib/story.ts`·`/ranking/<id>/card`가 랭킹 데이터에서 매번 계산하므로 숫자를 손으로 쓰는 단계가 없다.
3. **게시** — 같은 작업이 커밋·배포하면 홈 상단 Daily Chart 섹션, `/charts` 아카이브, `/charts/feed.xml`(캡션 + 4:5 이미지 enclosure)에 나타난다. SNS 계정은 이 피드를 Buffer·IFTTT·Zapier 등의 RSS 자동 게시에 연결한다.

## 선택 규칙 (`src/lib/daily-chart.ts`, 결정적)

- 후보: 공개 랭킹(미검증 제외), 국가 범위 아님, 8개 항목 이상, 예/아니오 지표 아님, 자동 시각화 가능, 카드 글꼴(Inter)로 그릴 수 있는 이름.
- 제외: 최근 180일 안에 나온 랭킹, 어제와 같은 카테고리.
- 요일별 주제: 월 Money, 화 Tech·AI, 수 People, 목 Energy, 금 Culture, 주말은 전체에서 최고점. 해당 주제에 후보가 없으면 전체에서 고른다.
- 점수: 올해/작년 자료(+3/+2), 인기 주제(+3), 상위 3개 집중(+2), 뚜렷한 1위(+2), 15~250개 항목(+1), 4년 이상 된 자료(−2), `wbx-` 세부 지표(−3). 동점은 날짜 기반 해시로 돌린다.
- 같은 카탈로그·날짜·기록이면 항상 같은 결과다.

## 운영

- 수동 실행: `npm run chart:daily [-- --date YYYY-MM-DD]`. 이미 있는 날짜는 덮어쓰지 않는다. 바꾸려면 파일을 지우고 다시 실행한다.
- 기록의 랭킹이 비공개가 되거나 조건을 벗어나면 빌드 경고만 내고 그날은 사이트에서 빠진다.
- 한계: 헤드라인은 데이터에서 계산한 사실 한 줄이다. 맥락 해설·인과 설명은 컬럼 몫이다.
