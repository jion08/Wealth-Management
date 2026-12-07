# J-재물관리 (내 집 물건 대장)

집 안의 물건을 공공기관 ERP 화면 스타일로 관리하는 정적 웹 앱입니다.
순수 HTML/CSS/JS + Firebase(Auth·Firestore)로만 동작하며 빌드 과정은 없습니다.

- 주소: https://wm.jion.studio
- 저장소: https://github.com/jion08/Wealth-Management
- 로그인: Google 계정(허용된 한 계정만 접속 가능, 주소는 저장소에 적지 않음)

## 화면

| 메뉴 | 내용 |
| --- | --- |
| 재물관리 | 물품대장 — 입력 폼 + 목록(수정·삭제·합계) |
| 품목등록 | 신규 품목 등록 화면 |
| 장소별조회 | 보관장소별 건수·수량·금액 집계 후 장소별 목록 |
| 취득/변동 | 취득·상태변경 이력(기간·구분 조회) |
| 폐기관리 | 폐기 처리 / 폐기 취소 |

그 밖에 통합검색, 회계연도 필터, JSON 내보내기/가져오기(백업·복원), 출력(인쇄)이 있습니다.

## 파일

- `index.html` — 화면 골격(로그인 화면 + ERP 셸)
- `style.css` — J-재물관리 스타일(11px 고밀도, 1px 실선, 직각)
- `app.js` — 화면 로직(그리드·폼·집계·백업)
- `data.js` — Firebase Auth / Firestore 데이터 계층
- `firestore.rules` — Firestore 보안 규칙(콘솔에 붙여넣기, 이메일 자리는 직접 채움)
- `CNAME` — GitHub Pages 사용자 도메인(`wm.jion.studio`)

## 계정 확인 방식

공개 저장소에 이메일 주소가 남지 않도록, 허용 계정은 `data.js`의
`ALLOWED_EMAIL_SHA256`(소문자·앞뒤 공백 제거 후 SHA-256)과만 비교합니다.
브라우저의 `crypto.subtle`은 HTTPS(또는 localhost)에서만 동작합니다.

## Firebase 설정 (최초 1회)

1. **Authentication > 로그인 방법**에서 `Google` 사용 설정
2. **Authentication > 설정 > 승인된 도메인**에 `wm.jion.studio`, `jion08.github.io` 추가
3. **Firestore Database > 규칙**에 `firestore.rules` 내용을 붙여넣고 게시
   (`<허용할_이메일>` 자리에 로그인할 Google 계정 주소를 직접 입력)

## 데이터 구조

`assets` 컬렉션의 문서 1건이 물품 1건입니다.

```
mgmtNo        관리번호 (MJ-YYYY-NNNN)
acqDate       취득일자 (YYYY-MM-DD)
status        사용중 | 수리중 | 보관중 | 폐기
name          품명
spec          규격/모델명
category      가전 | IT기기 | 가구 | 생활용품 | 도서·문구 | 기타
location      거실 | 내방 | 안방 | 주방 | 베란다 | 창고 | 욕실 | 현관 | 서재 | 기타
qty, unit     수량, 단위
unitPrice     취득단가(원)
amount        취득금액 = qty × unitPrice
note          비고
disposeDate, disposeReason   폐기일자, 폐기사유
history[]     취득·변동 이력 { type, at, from, to, memo, by }
createdAt, updatedAt, updatedBy
```
