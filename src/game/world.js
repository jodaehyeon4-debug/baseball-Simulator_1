// 바다 건너의 리그: 메이저리그와 일본 프로야구. 구단과 선수의 이름, 기록은 2026시즌의 실제 것이다(학습용. 상업 배포 안 함). 로고와 마크, 실제 구장은 쓰지 않는다.
// 자료: baseball-reference.com(메이저리그 10구단), npb.jp(일본 8구단). 줄의 뜻은 players.js와 같다.
// 등번호 일부와 투수의 폼, 빠르기, 구종은 게임에 맞춰 정한 것이라 실제와 다를 수 있음

// 리그마다 다른 것. lv: [아래 리그, 위 리그]의 수준(우리 리그는 47과 62), hard: 직접 뛰는 경기가 얼마나 어려워지나(0~1), games: 보름에 몇 경기, post: 가을야구의 단계, max: 정규시즌 연장전의 마지막 회
export const LAND = {
  kbo: { id: 'kbo', name: 'KBO 리그', t: ['퓨처스리그', '1군'], lv: [47, 62], sky: null, hard: [0, 0], games: () => 12, avg: 12, post: ['와일드카드 결정전', '준플레이오프', '플레이오프', '한국시리즈'], pre: '', best: ['골든글러브', '골든글러브'], fall: '정규시즌이 끝나고 5위 안에 들면 가을야구에 나가요.', where: '구단 순위' },
  npb: { id: 'npb', name: '일본 프로야구', t: ['일본 2군', '일본 1군'], lv: [55, 69], sky: 'dusk', hard: [0.3, 0.55], games: (s) => (s === 11 ? 11 : 12), avg: 143 / 12, max: 12, post: ['', '클라이맥스시리즈 퍼스트 스테이지', '클라이맥스시리즈 파이널 스테이지', '일본시리즈'], pre: '일본 ', best: ['베스트나인', '사와무라상'], fall: '한 리그의 여섯 구단 가운데 3위 안에 들면 클라이맥스시리즈에 나가요. 두 리그의 우승 팀이 일본시리즈에서 만나요.', where: '센트럴리그 순위' },
  mlb: { id: 'mlb', name: '메이저리그', t: ['트리플A', '메이저리그'], lv: [63, 77], sky: 'night', hard: [0.6, 1], games: (s) => (s % 2 ? 13 : 14), avg: 13.5, max: 30, post: ['와일드카드 시리즈', '디비전시리즈', '리그 챔피언십시리즈', '월드시리즈'], pre: 'MLB ', best: ['실버슬러거', '사이영상'], fall: '지구에서 1위를 하면 디비전시리즈로 바로 가요. 2위와 3위도 승률이 높으면 와일드카드로 나갈 수 있어요.', where: '지구 순위' },
};
export const landOf = (C) => LAND[C.land || 'kbo'];
export const levelOf = (C, lvl = C.lvl) => landOf(C).lv[lvl];

// 구단: [이름, 짧은 이름, 가슴 글씨, 모자와 소매, 테두리, 점수판, 리그, 도시]
const T = (land, group, L) => Object.entries(L).map(([id, [name, short, mark, main, accent, c, city]]) => [id, { id, name, short, mark, letter: mark[0], main, accent, c, land, group, city }]);
export const FAR = Object.fromEntries([
  ...T('mlb', '내셔널리그 서부지구', { lad: ['로스앤젤레스 다저스', '다저스', 'Dodgers', '#123f8c', '#c8202f', '#2a62bd', '로스앤젤레스'], sdp: ['샌디에이고 파드리스', '파드리스', 'Padres', '#3a2a20', '#e0a92e', '#7a5a34', '샌디에이고'], sfg: ['샌프란시스코 자이언츠', '자이언츠', 'Giants', '#1c1a1a', '#e8632a', '#d9581f', '샌프란시스코'], ari: ['애리조나 다이아몬드백스', '애리조나', 'Arizona', '#8f1d30', '#d8c7a0', '#a32a3f', '피닉스'], col: ['콜로라도 로키스', '콜로라도', 'Rockies', '#33246b', '#b9bcc4', '#5a48a0', '덴버'] }),
  ...T('mlb', '아메리칸리그 동부지구', { nyy: ['뉴욕 양키스', '양키스', 'New York', '#16213e', '#c3c9d3', '#33466f', '뉴욕'], bos: ['보스턴 레드삭스', '보스턴', 'Boston', '#a81e2d', '#14233f', '#c0333f', '보스턴'], tor: ['토론토 블루제이스', '토론토', 'Toronto', '#1d4fa0', '#d3dbe6', '#2f69c4', '토론토'], bal: ['볼티모어 오리올스', '볼티모어', 'Orioles', '#1b1a19', '#e0601d', '#d9661f', '볼티모어'], tbr: ['탬파베이 레이스', '탬파베이', 'Rays', '#12264a', '#8fc1e6', '#3f78a8', '탬파'] }),
  ...T('npb', '센트럴리그', { yom: ['요미우리 자이언츠', '요미우리', 'Yomiuri', '#1b1817', '#ea6a1b', '#d9641c', '도쿄'], han: ['한신 타이거스', '한신', 'Hanshin', '#1a1a1c', '#f1cf2b', '#a88f12', '오사카'], yok: ['요코하마 DeNA 베이스타스', '요코하마', 'Yokohama', '#15539e', '#d8dee8', '#2c70c2', '요코하마'], hir: ['히로시마 도요 카프', '히로시마', 'Hiroshima', '#b8202b', '#1c2340', '#cc333c', '히로시마'], yak: ['도쿄 야쿠르트 스왈로스', '야쿠르트', 'Swallows', '#1c3f6d', '#8bc34a', '#3b6b4c', '도쿄'], chu: ['주니치 드래건스', '주니치', 'Dragons', '#12408c', '#c8d3e2', '#2b5fb0', '나고야'] }),
  ...T('npb', '퍼시픽리그', { sbh: ['후쿠오카 소프트뱅크 호크스', '소프트뱅크', 'Hawks', '#23221f', '#f3c61a', '#a48a14', '후쿠오카'], ham: ['홋카이도 닛폰햄 파이터스', '닛폰햄', 'Fighters', '#1b5a8f', '#c3a45a', '#3479b3', '삿포로'] }),
]);
export const FARS = Object.keys(FAR);

export const SQUADS = {
  lad: {
    bat: ['16 스미스 .260 10 0 276 45', '5 프리먼 .288 16 7 657 116 L', '25 에드먼 .247 8 7 331 67 L', '13 먼시 .252 29 3 561 140 L', '50 베츠 .257 23 2 528 58', '37 에르난데스 .267 16 5 491 135', '44 파헤스 .274 23 13 574 113', '23 터커 .233 17 12 627 105 L', '17 오타니 .275 30 11 618 152 L'],
    pen: ['60 엔리케스 2.85 60 Over 13 four,slider,cutter,two', '86 드라이어 3.20 64 C 5 four,slider,curve,change L', '66 스콧 2.69 63 C 10 four,slider,two,change L'],
    start: ['18 야마모토 2.53 185 A 9 four,split,curve,cutter', '70 로블레스키 3.66 140 C 8 four,cutter,slider,curve L', '11 사사키 4.49 122 Over 11 four,split,slider,sweeper', '80 시핸 4.57 112 B 8 four,change,slider,curve', '17 오타니 1.79 85 A 12 four,sweeper,split,cutter'],
  },
  sdp: {
    bat: ['54 페르민 .203 4 1 265 56', '15 프랜스 .295 21 1 500 108', '9 크로넨워스 .225 7 9 425 97 L', '13 마차도 .217 30 5 677 144', '2 보가츠 .231 13 22 606 109', '5 로리아노 .203 7 7 206 65', '3 메릴 .254 26 27 664 160 L', '23 타티스 .289 25 38 704 130', '41 안두하 .259 5 2 254 38'],
    pen: ['58 페랄타 3.61 77 C 7 two,change,slider,four L', '50 모레혼 2.83 86 B 11 two,slider,four,change L', '22 밀러 1.67 70 Over 17 four,slider,change,cutter'],
    start: ['34 킹 3.21 185 A 5 two,change,sweeper,four', '10 뷸러 4.63 153 B 5 four,cutter,kcurve,slider', '98 바스케스 3.90 140 A 5 four,cutter,sweeper,curve', '37 캐닝 5.68 88 Over 4 four,change,slider,curve'],
  },
  sfg: {
    bat: ['14 캐버노 .229 1 1 166 50 L', '16 데버스 .258 37 0 633 161 L', '1 아라에즈 .324 4 10 464 21 L', '26 채프먼 .235 7 0 352 81', '2 아다메스 .230 21 5 505 139', '17 라모스 .264 9 3 306 82', '39 길버트 .238 11 3 393 71 L', '51 이정후 .276 10 12 579 57 L', '8 엘드리지 .269 17 1 448 119 L'],
    pen: ['29 브루베이커 3.58 60 A 5 two,slider,curve,change', '67 윈 3.35 43 Over 9 four,split,slider,two', '46 킬리안 4.26 44 Over 9 four,cutter,kcurve,change'],
    start: ['62 웹 4.31 160 Side 5 two,sweeper,change,cutter', '65 루프 4.01 155 A 4 two,curve,cutter,change', '38 레이 3.08 122 B 6 four,slider,kcurve,change L', '12 하우저 4.02 109 Over 5 two,change,curve,slider', '54 말레 5.13 94 A 3 four,split,cutter,slider'],
  },
  ari: {
    bat: ['14 모레노 .311 16 6 549 80', '6 바르가스 .254 9 3 486 49 L', '4 마르테 .249 22 4 624 86 L', '28 아레나도 .255 30 4 599 120', '2 페르도모 .262 9 21 680 86 L', '12 구리엘 .210 2 1 201 38', '21 월드슈미트 .256 3 7 284 85', '7 캐롤 .239 22 21 671 151 L', '25 델카스티요 .193 5 1 197 56 L'],
    pen: ['45 클라크 2.96 73 A 6 four,change,slider,two', '37 킨켈 4.12 67 Over 8 four,slider,curve,change', '38 시월드 6.23 39 Side 3 four,sweeper,change,slider'],
    start: ['57 로드리게스 2.89 189 A 3 four,change,cutter,curve L', '29 켈리 4.94 162 A 3 four,change,cutter,curve', '32 파트 3.77 136 B 5 four,sweeper,change,curve', '34 소로카 3.41 116 A 5 four,slurve,change,two', '23 갤런 6.07 105 Over 4 four,kcurve,change,cutter'],
  },
  col: {
    bat: ['15 굿맨 .245 41 5 574 175', '34 럼필드 .300 16 0 631 86 L', '47 줄리앙 .208 3 5 276 71 L', '12 캐로스 .253 13 5 475 100', '14 토바르 .219 13 8 506 129', '31 매카시 .291 15 32 596 95 L', '9 캐리그 .279 12 11 372 89 L', '2 프리먼 .247 3 6 288 34', '22 모니악 .238 23 1 436 120 L'],
    pen: ['60 메히아 5.27 70 Over 9 four,slider,change,two', '83 베르나르디노 2.81 64 Side 1 two,cutter,curve,change L', '68 로마노 4.21 25 Over 8 four,slider,split,two'],
    start: ['11 스가노 5.37 154 A 2 four,split,cutter,sweeper', '21 프리랜드 6.65 135 C 1 four,curve,change,cutter L', '18 펠트너 5.40 123 A 6 four,change,slider,curve', '24 로렌젠 7.08 115 A 5 four,change,sweeper,curve'],
  },
  nyy: {
    bat: ['28 웰스 .186 14 4 388 103 L', '48 골드슈미트 .252 18 1 380 86', '13 치좀 .231 19 41 532 157 L', '19 맥마흔 .213 11 3 360 106 L', '72 카바예로 .231 14 34 456 111', '35 벨린저 .264 17 12 562 89 L', '12 그리셤 .211 18 9 484 89 L', '99 저지 .241 18 5 285 85', '22 라이스 .264 41 3 667 162 L'],
    pen: ['58 블랙번 1.59 85 A 3 two,cutter,curve,change', '47 헤드릭 2.18 78 Over 6 four,split,slider,curve L', '53 베드나 2.47 69 Over 9 four,split,curve,slider'],
    start: ['31 슐리틀러 1.95 193 Over 12 four,cutter,curve,two', '98 워런 3.92 156 A 5 four,sweeper,change,two', '40 웨더스 3.60 137 B 8 four,change,sweeper,slider L', '45 콜 3.61 127 B 9 four,slider,kcurve,change', '54 프리드 2.80 112 A 5 four,curve,sweeper,change L'],
  },
  bos: {
    bat: ['12 웡 .233 4 3 238 57', '40 콘트레라스 .275 27 3 535 135', '2 카이너팔레파 .242 2 8 183 27', '5 더빈 .248 13 20 586 79', '32 모나스테리오 .233 6 4 347 68', '16 듀란 .207 20 21 608 165 L', '3 라파엘라 .285 16 17 576 117', '52 아브레우 .248 24 8 681 141 L', '7 요시다 .274 5 2 297 33 L'],
    pen: ['57 와이서트 3.26 60 A 5 four,sweeper,change,two', '59 모란 3.15 65 C 5 four,change,slider,curve L', '44 채프먼 1.92 51 Over 15 four,split,slider,two L'],
    start: ['54 그레이 2.72 169 A 2 four,sweeper,curve,cutter', '70 톨리 3.03 148 B 10 four,change,slider,cutter L', '55 수아레즈 3.22 148 A 1 two,change,curve,cutter L', '66 베요 4.33 116 A 7 two,change,sweeper,cutter', '64 베넷 3.65 113 C 5 four,change,slider,two L'],
  },
  tor: {
    bat: ['59 발렌수엘라 .222 9 2 271 69 L', '27 게레로 .260 9 7 609 81', '22 클레멘트 .259 9 7 621 58', '7 오카모토 .232 33 1 636 183', '0 히메네스 .244 9 20 508 94 L', '3 스트로 .241 3 7 330 44', '5 바쇼 .243 7 9 365 71 L', '38 룩스 .277 10 1 450 64 L', '4 스프링어 .249 15 12 517 95'],
    pen: ['68 플루하티 3.30 62 Side 2 cutter,sweeper,four,change L', '71 로저스 1.77 71 Sub -4 two,slider,curve,change', '77 발랜드 1.27 78 Over 12 four,kcurve,cutter,change'],
    start: ['84 시즈 2.40 169 B 10 four,slider,change,kcurve', '34 가우스먼 4.38 127 Over 5 four,split,slider,two', '39 예새비지 3.69 97 Over 5 four,split,slider,sweeper', '31 슈어저 5.74 84 A 4 four,slider,change,curve', '46 코빈 5.51 80 C 2 two,slider,cutter,change L'],
  },
  bal: {
    bat: ['29 바사요 .222 18 0 399 106 L', '25 알론소 .267 43 5 700 169', '7 홀리데이 .229 7 8 354 84 L', '16 마요 .228 24 4 454 138', '2 헨더슨 .225 24 10 702 156 L', '3 워드 .246 7 4 506 103', '17 카우저 .226 13 10 392 121 L', '9 오닐 .212 10 1 260 72', '35 러치맨 .251 8 0 284 40 L'],
    pen: ['60 누녜스 4.07 59 Over 8 four,slider,change,two', '50 가르시아 3.09 67 A 5 four,split,curve,slider', '36 키트리지 3.54 48 A 6 two,slider,cutter,four'],
    start: ['34 배즈 4.11 179 B 9 four,kcurve,cutter,change', '28 로저스 4.03 169 A 3 four,change,sweeper,slider L', '63 영 3.56 156 Over 4 four,curve,split,cutter', '38 브래디시 4.12 155 Over 5 two,slider,curve,change', '40 배싯 4.41 102 A 2 two,cutter,sweeper,curve'],
  },
  tbr: {
    bat: ['40 포르테스 .258 6 0 323 45', '62 아란다 .274 22 0 668 163 L', '1 팔라시오스 .235 10 17 399 68 L', '13 카미네로 .276 42 3 702 129', '6 월스 .222 2 21 433 105 L', '14 심슨 .306 0 46 612 48 L', '31 멀린스 .205 15 21 502 97 L', '24 메사 .260 14 9 262 53 L', '2 디아즈 .293 22 3 686 98'],
    pen: ['55 설서 4.31 56 A 4 four,change,cutter,slider', '49 켈리 2.44 73 Side 3 two,sweeper,cutter,change', '47 베이커 1.44 62 Over 10 four,change,slider,two'],
    start: ['28 마르티네스 3.10 180 A 3 four,change,cutter,curve', '57 라스무센 2.67 172 B 8 four,cutter,sweeper,two', '61 시모어 4.21 132 C 3 four,change,cutter,sweeper L', '18 맥클라나한 3.36 118 B 10 four,change,curve,slider L', '21 잭스 3.53 112 A 9 sweeper,four,change,two'],
  },
  yom: {
    bat: ['27 기시다 .239 4 0 201 37', '39 달벡 .252 25 0 543 181', '32 우라타 .271 0 36 474 59 L', '49 마스다 .236 6 1 176 45', '35 이즈구치 .264 8 9 524 64 L', '13 캐비지 .235 13 4 370 119 L', '12 마쓰모토 .274 3 17 464 60', '44 사사키 .253 10 9 385 85 L', '6 사카모토 .175 5 0 173 44'],
    pen: ['41 나카가와 2.56 38 C 2 four,slider,two,change L', '15 다이세이 2.15 29 Side 9 four,fork,slider,two', '92 마르티네스 1.38 52 Over 11 four,split,kcurve,change'],
    start: ['97 이노우에 2.02 147 C 4 four,slider,change,fork L', '21 다케마루 3.27 126 A 3 four,change,slider,curve L', '45 휘틀리 2.31 81 Over 7 four,curve,change,cutter', '20 도고 2.48 80 Over 3 four,fork,slider,curve', '11 다나카 3.42 68 A 1 slider,split,four,two'],
  },
  han: {
    bat: ['12 사카모토 .197 10 2 319 98', '3 오야마 .285 20 0 591 88', '51 나카노 .287 0 9 581 83 L', '8 사토 .306 39 8 614 164 L', '0 기나미 .211 1 2 163 41 L', '58 마에가와 .218 5 0 214 45 L', '5 지카모토 .306 5 12 414 53 L', '1 모리시타 .292 35 3 616 95', '67 다카테라 .219 3 12 385 79 L'],
    pen: ['30 기노시타 1.58 51 Over 5 four,fork,slider,curve', '13 이와자키 2.54 46 C -1 four,slider,change,fork L', '98 돌리스 2.20 49 A 7 two,fork,slider,four'],
    start: ['41 무라카미 1.85 180 Over 2 four,cutter,fork,change', '29 다카하시 1.87 159 C 4 two,cutter,change,curve L', '35 사이키 2.51 154 Over 5 four,fork,slider,curve', '49 오타케 2.74 101 C -4 four,change,two,slider L', '54 구도 1.05 60 Over 6 four,cutter,fork,slider'],
  },
  yok: {
    bat: ['5 마쓰오 .248 4 1 300 34', '25 쓰쓰고 .260 20 0 398 103 L', '2 마키 .283 30 2 474 85', '51 미야자키 .254 11 0 381 47', '9 하야시 .214 2 6 195 39 L', '7 사노 .262 8 0 522 74 L', '61 에비나 .240 5 6 385 88', '4 와타라이 .274 9 6 516 73 L', '42 엔카르나시온 .293 11 1 252 50'],
    pen: ['64 하마치 1.10 32 Over 3 four,cutter,fork,curve', '13 이세 3.02 47 Side 3 four,fork,slider,two', '43 레이놀즈 1.59 62 Over 9 four,slider,change,two'],
    start: ['11 아즈마 2.40 161 A 1 four,change,cutter,slider L', '14 이시다 2.91 120 Over 2 four,fork,slider,curve', '59 다이라 3.30 106 Side 1 sweeper,two,cutter,change', '46 오가타 3.29 87 A 4 four,slider,fork,cutter', '28 시노기 4.65 71 Over 4 four,fork,slider,cutter'],
  },
  hir: {
    bat: ['31 사카쿠라 .251 15 3 576 117 L', '95 몬테로 .232 13 0 334 78', '33 기쿠치 .234 7 3 540 103', '10 사사키 .254 6 3 421 55', '51 고조노 .257 1 4 401 50 L', '55 파비안 .223 16 0 364 68', '43 오모리 .222 6 12 348 92 L', '99 나바라 .247 3 6 285 44', '57 모치마루 .183 6 0 299 77 L'],
    pen: ['68 다카 1.90 52 C 3 four,slider,fork,change L', '67 헌 1.53 35 B 9 four,change,slider,two L', '13 모리우라 2.37 60 Over 0 four,change,slider,curve L'],
    start: ['28 도코다 2.76 143 A 1 two,change,cutter,curve L', '18 모리시타 3.60 137 Over 2 four,curve,cutter,change', '20 구리바야시 2.89 121 Over 3 four,fork,cutter,curve', '41 오카모토 4.25 101 A 2 four,slider,change,curve', '16 모리 3.54 94 C 2 four,cutter,change,curve L'],
  },
  yak: {
    bat: ['57 고가 .259 1 2 337 28', '13 오수나 .220 8 0 283 51', '60 다케오카 .223 4 1 291 74 L', '0 아카하네 .241 6 9 326 96', '7 나가오카 .248 8 5 533 72 L', '25 산타나 .251 17 0 447 119', '50 이와타 .256 1 39 456 81 L', '45 마스다 .293 9 4 445 74', '33 우치야마 .231 5 3 348 65'],
    pen: ['24 호시 2.63 48 Side 2 two,cutter,fork,slider', '17 시미즈 3.74 43 Over 3 four,fork,curve,slider', '53 키하다 3.86 37 C 7 four,slider,change,two L'],
    start: ['46 야마노 2.33 162 A 1 four,slider,change,curve L', '18 오쿠가와 2.88 156 A 2 four,slider,fork,curve', '21 요시무라 4.84 113 Over 1 four,slider,fork,curve', '28 마쓰모토 4.14 104 B 1 four,sweeper,change,cutter', '47 다카하시 4.33 95 C 5 four,change,slider,curve L'],
  },
  chu: {
    bat: ['9 이시이 .264 7 0 397 91', '66 보슬러 .187 8 0 271 77 L', '7 후쿠나가 .280 10 15 442 76', '25 이시카와 .249 11 1 389 68', '5 무라마쓰 .258 6 4 530 85 L', '63 이타야마 .235 6 1 202 49 L', '1 오카바야시 .231 3 2 345 40 L', '55 호소카와 .226 25 3 604 155', '42 사노 .220 23 0 358 97'],
    pen: ['28 하시모토 4.58 39 C 4 four,slider,change,curve L', '46 요시다 2.44 48 Over 1 four,fork,slider,curve L', '90 마쓰야마 1.70 42 Over 6 four,fork,cutter,slider'],
    start: ['21 가네마루 2.91 160 A 3 four,change,slider,fork L', '17 야나기 2.34 150 A -1 four,cutter,curve,change', '22 오노 2.45 143 C 0 two,cutter,change,four L', '19 다카하시 2.62 123 Over 6 four,split,cutter,kcurve', '99 뮬러 2.69 120 B 4 four,slider,curve,change L'],
  },
  sbh: {
    bat: ['62 우미노 .197 1 0 271 69', '5 야마카와 .178 11 0 212 60', '8 마키하라 .300 5 11 511 89 L', '24 구리하라 .271 40 0 628 116 L', '36 쇼지 .244 1 22 304 76 L', '31 마사키 .274 28 0 478 89', '23 슈토 .275 4 30 550 81 L', '9 야나기타 .302 19 0 495 88 L', '3 곤도 .309 32 6 601 98 L'],
    pen: ['66 마쓰모토 2.22 56 Over 3 four,fork,curve,slider', '54 오수나 2.58 45 A 6 four,change,cutter,two', '40 스기야마 3.23 53 Over 10 four,fork,slider,curve'],
    start: ['26 오쓰 2.68 144 A 2 four,change,cutter,curve', '10 우와사와 2.39 135 Over 1 four,fork,slider,curve', '49 마쓰모토하루 2.66 125 C 3 four,cutter,change,curve L', '41 마에다 2.10 111 A 2 four,change,slider,curve L', '64 가미차타니 3.26 91 A 2 two,cutter,slider,fork'],
  },
  ham: {
    bat: ['27 다미야 .266 7 4 289 55 L', '21 기요미야 .237 23 2 513 100 L', '58 나라마 .249 5 7 250 65', '30 군지 .251 7 0 381 58', '43 미즈노 .289 11 16 553 90 L', '5 노무라 .257 17 4 429 92', '53 미즈타니 .239 6 2 217 55', '66 만나미 .257 21 0 466 114', '99 레예스 .313 32 0 531 100'],
    pen: ['34 호리 2.60 34 Side 3 four,slider,change,curve L', '31 다나카 4.26 38 Over 6 four,fork,slider,curve', '54 야나가와 1.56 52 Over 7 four,fork,cutter,curve'],
    start: ['17 이토 3.18 172 A 2 four,sweeper,change,cutter', '15 기타야마 2.56 147 Over 5 four,fork,change,curve', '59 다쓰 2.96 124 Over 5 four,fork,slider,curve', '14 가토 2.90 115 C -3 four,curve,fork,cutter L', '16 아리하라 4.44 103 A 1 two,change,fork,cutter'],
  },
};

// 돈: 게임에서는 1달러를 1,350원, 100엔을 830원으로 셈함(2026년 12월 무렵의 환율). v는 만 원
const comma = (x) => x.toLocaleString();
export const RATE = { mlb: 1350, npb: 8.3 };
export function cash(v, land) { const n = v / RATE[land]; if (land === 'mlb') { const m = Math.max(1, Math.round(n / 10) * 10); return m >= 10000 ? `${Math.floor(m / 10000)}억${m % 10000 ? ` ${comma(m % 10000)}만` : ''} 달러` : `${comma(m)}만 달러`; } const y = Math.round(n / 100) * 100; return y >= 10000 ? `${Math.floor(y / 10000)}억${y % 10000 ? ` ${comma(y % 10000)}만` : ''} 엔` : `${comma(y)}만 엔`; }
// 포스팅 이적료(2026년 한미 선수계약협정): 보장액 2,500만 달러까지 20%, 그다음 2,500만 달러는 17.5%, 5,000만 달러가 넘는 몫은 15%. v는 만 원
export function fee(v) { const d = v / RATE.mlb, a = Math.min(d, 2500) * 0.2 + Math.max(0, Math.min(d, 5000) - 2500) * 0.175 + Math.max(0, d - 5000) * 0.15; return a * RATE.mlb; }
