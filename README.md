# portfolio_web

이지원의 포트폴리오 사이트입니다. 빌드 과정 없이 HTML, CSS, JS만으로 만든 정적 사이트이고, GitHub Pages로 배포합니다.

배포 주소: https://jiwonlee42.github.io/portfolio_web/

## 구조

```
site/                  배포되는 폴더 (이 안의 파일만 공개됩니다)
  index.html           홈
  projects/            프로젝트 상세 4페이지
  nhn/                 NHN 버전 홈 (아래 "회사별 별도 경로" 참고)
  404.html
  assets/
    style.css          스타일. 색은 Wanted Montage semantic 토큰
    site.js            언어/테마 전환, 메뉴, 스크롤 리빌, 목차, GitHub 활동 그래프
    variants.js        ?c=코드 로 열었을 때 바뀌는 내용 (아래 참고)
    data/contributions.js   GitHub 기여 데이터 (자동 갱신)
    data/posts.js           기술 블로그 글 목록 (자동 갱신)
    img/
scripts/update-contributions.py
scripts/update-posts.py
.github/workflows/pages.yml
```

## 로컬에서 보기

```bash
python3 -m http.server 4173 --directory site
```

브라우저에서 http://localhost:4173 을 엽니다. `site/index.html`을 파일로 바로 열어도 됩니다.

## 내용 고치기

- 텍스트는 각 HTML 안에 있고, 모든 문장은 `data-l="ko"`와 `data-l="en"` 한 쌍으로 들어 있습니다. 한쪽만 고치면 다른 언어와 어긋나니 같이 고칩니다.
- 기본 언어는 한국어입니다. 주소 뒤에 `?lang=en`을 붙이면 영어로 열립니다.

## 상대에 따라 다르게 보이기 (`?c=코드`)

`site/assets/variants.js`에 코드별 설정을 적고, 주소 뒤에 `?c=코드`를 붙여 공유합니다.

```
https://jiwonlee42.github.io/portfolio_web/?c=infra
```

바꿀 수 있는 것: 히어로 두 줄, 프로젝트 카드 순서, 기술 스택 그룹 순서, 푸터 문장, 탭 제목.
이 방식으로 열린 페이지는 검색 결과에서 제외(noindex)되고, 다른 페이지로 이동해도 코드가 유지됩니다.
같은 탭에서 기본 화면으로 돌아가려면 `?c=none`처럼 없는 코드로 한 번 열면 됩니다.

주의:
- 이 파일과 코드는 **공개**됩니다. 회사 이름을 코드로 쓰지 말고 의미 없는 짧은 코드(예: `k7f3`)를 쓰세요. 코드와 회사의 대응표는 비공개 메모에 따로 둡니다.
- 사실인 내용만 적습니다.

## 회사별 별도 경로 (`/회사명/`)

히어로 문구나 프로젝트 순서 정도가 아니라 **어떤 프로젝트를 아예 보여줄지**까지 다르게 하고 싶으면, `?c=코드` 대신 `site/` 아래에 별도 폴더(예: `site/nhn/`)를 만듭니다.

```
https://jiwonlee42.github.io/portfolio_web/nhn/
```

만드는 방법: `site/index.html`을 그 폴더로 복사한 뒤
- 상대경로를 한 단계 조정합니다: `assets/…` → `../assets/…`, `projects/…` → `../projects/…`
- 보여줄 프로젝트 카드만 남기고 순서를 정리합니다 (숨기는 프로젝트의 활동·수상 항목 속 링크도 함께 정리)
- 헤드라인과 소개 문단을 그 지원처에 맞게 다시 씁니다
- `<meta name="robots" content="noindex,nofollow">`를 head에 추가해 검색 결과에서 뺍니다
- `assets/`, `projects/`, `assets/data/*`는 그대로 재사용합니다(복사하지 않음). 그래서 GitHub 활동 그래프·블로그 글 목록은 자동으로 최신 상태를 따라가고, 프로젝트 상세 페이지를 고치면 회사별 페이지에도 그대로 반영됩니다.

이렇게 만든 폴더도 `?c=코드`와 마찬가지로 **공개**됩니다. 회사 이름이 URL에 그대로 남으니, 그 회사에만 보내는 링크로만 쓰고 다른 곳에 붙여넣지 않습니다.

## GitHub 활동 그래프

`site/assets/data/contributions.js`가 그래프 데이터입니다. 배포할 때마다, 그리고 매주 월요일에 Actions가 최신 값으로 새로 받아 배포합니다(저장소의 파일은 바뀌지 않습니다). 저장소의 값을 직접 갱신하려면:

```bash
python3 scripts/update-contributions.py
```

## 블로그 글과 통계 숫자

블로그 섹션은 `site/assets/data/posts.js`(기술 블로그 jiwon.log의 posts.json에서 받은 글 목록)로 그립니다. 제목이 `[Spring] …`처럼 대괄호로 시작하면 대괄호 안의 말이 태그로 표시됩니다.
통계 카드의 숫자(GitHub에 기여한 날, 기여 수, 프로젝트 수, 글 수)는 이 데이터 파일과 페이지의 프로젝트 카드 개수에서 계산되어, 데이터가 갱신되면 같이 바뀝니다.
배포할 때와 매주 월요일에 Actions가 두 데이터 파일을 새로 받아 배포합니다. 저장소의 파일을 직접 갱신하려면:

```bash
python3 scripts/update-posts.py
```

## 배포

`main`에 푸시하면 GitHub Actions(`.github/workflows/pages.yml`)가 `site/`를 Pages에 배포합니다.
