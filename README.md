# Rubi Garage

https://rubigarage.com 화면에는 창고 하나만 있습니다. 누르면 셔터가 올라가고, 안에 그 주의 하이라이트 제품이 팔레트 위에 놓여 있습니다.

## 매주 바꾸는 법

1. `data/week.json`을 고칩니다.
   - `week`: 그 주 월요일 날짜. 뒷벽의 Week 숫자가 여기서 계산됩니다
   - `sample`: 실제 제품을 넣으면 `false`
   - `items`: 제품. 5개 기준 배치이며 더 넣으면 뒤쪽에 놓입니다
     - `name` 이름, `note` 이름 아래 작은 글, `desc` 설명, `price` 가격(비우면 숨김), `url` 스마트스토어 상품 주소
     - `channel`: `online`은 나무 팔레트와 스마트스토어 버튼, `offline`은 블루 팔레트와 "오프라인 전용" 팻말, 매장 안내 버튼
     - `image`: 배경이 투명한 PNG 경로(예: `images/goods/wheel.png`). 비우면 `draw` 그림(`bicycle`, `wheels`, `drawers`, `tires`, `shoes`)
     - `width`: 팔레트 위 폭. 팔레트가 2.3
   - `shop`: 오프라인 전용 상품에 보이는 매장 이름, 주소, 시간, 전화, 안내 페이지
2. `python3 tools/build.py` 를 실행합니다.

## 할인 상자

양쪽 선반의 상자를 누르면 바닥으로 떨어지고, 뚜껑이 열리면서 할인 상품이 하나씩 나옵니다. 어느 상자를 눌러도 `data/deals.json`의 상품이 무작위로, 한 바퀴 돌 때까지 겹치지 않게 나옵니다.

- `sample`: 실제 상품을 넣으면 `false`. `true`인 동안에는 할인율과 가격이 `00%`, `000,000원`으로 보입니다
- `items`: 할인율이 높은 상품만 넣습니다. 개수 제한은 없습니다
  - `was` 정가, `now` 판매가: 숫자만. 할인율은 빌드할 때 계산하고(소수점 버림), 판매가가 정가보다 낮지 않으면 멈춥니다
  - `name`, `note`, `desc`, `channel`, `url`, `image`, `width`는 `week.json`과 같습니다. `draw`는 `wheels`, `shoe`, `tires`, `helmet`, `bottle`, `saddle`도 쓸 수 있습니다
- 고친 뒤 `python3 tools/build.py`를 실행합니다. 스마트스토어 가격이 바뀌면 여기도 함께 고쳐야 합니다

## 물음표 상자와 코인 달리기

뒷벽 가운데 물음표 상자를 누르면 강아지가 뛰어들고 게임이 시작됩니다. 강아지는 저절로 달리고, 화면을 누르거나 스페이스바를 누르면 뜁니다. 길게 누르면 더 높이 뜁니다. 콘에 부딪히면 코인 5개를 잃고, 타이어를 밟으면 높이 튀고, 파란 상자를 위에서 밟으면 코인 3개가 나옵니다. 큰 코인은 5개입니다.

- `data/game.json`
  - `seconds`: 제한시간
  - `steps`: 코인 `coins`개부터 `percent`% 할인. 개수와 단계는 자유롭게 바꿉니다
  - `code`, `url`: 그 단계의 쿠폰 번호와 쿠폰 받는 주소. 결과 화면에 보입니다
  - `sample`: `true`이면 결과 화면에 "할인을 받는 방법은 준비하고 있습니다"만 나옵니다
- 사이트에 서버가 없어서 쿠폰 번호는 페이지 코드에 그대로 들어갑니다. 게임을 하지 않고도 찾아낼 수 있으니, 공개되어도 괜찮은 할인율과 수량으로 만드세요
- 난이도 기준(자동으로 8판씩): 가만히 있으면 평균 3개, 아무 때나 누르면 17개, 장애물을 잘 피하면 87개

## 공지사항

오른쪽 작은 문을 누르면 들어가는 게시판입니다. `data/notice.json`에 최신 글을 맨 위에 추가하고 빌드합니다. (`date`, `title`, `body`는 문단 목록)

## 계절과 날씨

- 계절(서울 날짜 기준): 3~5월 벚꽃이 내림, 6~8월 효과 없음, 9~11월 셔터 앞에 낙엽, 12~2월 간판 아래 처마에 눈
- 날씨: 서울 반포의 지금 예보가 비면 비, 눈이면 눈이 내립니다. MET Norway Locationforecast를 방문자 브라우저에서 직접 부르고 3시간 동안 저장해 씁니다. 못 불러오면 효과 없이 보입니다. 출처 표기(CC BY 4.0)는 공지사항 게시판 아래에 있으니 지우지 마세요
- 쌓인 눈은 커서나 손가락으로 쓸면 떨어져 바닥에 쌓입니다. 눈이 오는 날에는 천천히 다시 쌓이고, 창고에 들어갔다 나오면 처음 상태로 돌아갑니다. 가을 낙엽도 쓸면 흩날립니다
- 미리 보기: `?season=spring&weather=rain` (season: spring, summer, autumn, winter / weather: clear, rain, snow)

## 구조

- `index.html`, `sitemap.xml` 빌드 결과물(직접 고치지 않음)
- `assets/game.js` 코인 달리기(물음표 상자를 누를 때만 불러옴)
- `assets/scene.js` 창고, 셔터, 카메라 / `assets/site.css` 글자와 버튼
- `assets/dog-walk.webp`, `assets/dog-sit.webp` 강아지. 루비개러지 릴스의 원화 프레임을 떼어 만든 것. 셔터가 내려가 있으면 문 옆에서 자고, 열면 함께 들어갑니다. 바닥이나 제품을 누르면 그 자리로 갑니다. 강아지를 누르면 "BOW WOW", 한 번 더 누르면 "I am DoDo" 말풍선이 뜹니다(글자 모양은 Bangers, The Bangers Project Authors, SIL Open Font License 1.1). `note`가 `B grade`인 제품 옆에 앉으면 반창고를 붙입니다
- `https://rubigarage.com/#notice` 은 공지사항 게시판으로 바로 들어갑니다
- `https://rubigarage.com/#open` 은 셔터가 열린 상태로 시작합니다
- 자바스크립트가 꺼져 있으면 제품 목록이 글로 보입니다
