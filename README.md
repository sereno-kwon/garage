# Rubi Garage

https://rubigarage.com 화면에는 창고 하나만 있습니다. 누르면 셔터가 올라가고, 안에 그 주의 하이라이트 제품이 팔레트 위에 놓여 있습니다.

## 매주 바꾸는 법

1. `data/week.json`을 고칩니다.
   - `week`: 그 주 월요일 날짜. 뒷벽의 Week 숫자가 여기서 계산됩니다
   - `sample`: 실제 제품을 넣으면 `false`
   - `items`: 제품. 5개 기준 배치이며 더 넣으면 뒤쪽에 놓입니다
     - `name` 이름, `note` 이름 아래 작은 글, `desc` 설명, `price` 가격(비우면 숨김), `url` 스마트스토어 상품 주소
     - `channel`: `online`은 나무 팔레트와 스마트스토어 버튼, `offline`은 블루 팔레트와 "오프라인 전용" 팻말, 매장 안내 버튼
     - `image`: 배경이 투명한 PNG 경로(예: `images/goods/wheel.png`). 비우면 `draw` 그림(`bicycle`, `wheels`, `drawers`, `tires`, `boxes`)
     - `width`: 팔레트 위 폭. 팔레트가 2.3
   - `shop`: 오프라인 전용 상품에 보이는 매장 이름, 주소, 시간, 전화, 안내 페이지
2. `python3 tools/build.py` 를 실행합니다.

## 구조

- `index.html`, `sitemap.xml` 빌드 결과물(직접 고치지 않음)
- `assets/scene.js` 창고, 셔터, 카메라 / `assets/site.css` 글자와 버튼
- `assets/dog-walk.webp`, `assets/dog-sit.webp` 강아지. 루비개러지 릴스의 원화 프레임을 떼어 만든 것. 셔터가 내려가 있으면 문 옆에서 자고, 열면 함께 들어갑니다. 바닥이나 제품을 누르면 그 자리로 갑니다. `note`가 `B grade`인 제품 옆에 앉으면 반창고를 붙입니다
- `https://rubigarage.com/#open` 은 셔터가 열린 상태로 시작합니다
- 자바스크립트가 꺼져 있으면 제품 목록이 글로 보입니다
