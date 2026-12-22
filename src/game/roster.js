// 가상 구단 두 팀의 이름과 선수 명단. 번호 i(0~8) = 수비 자리 − 1
export const CLUB = { home: { name: '섬진강 웨이브스', short: '웨이브스', c: '#2b57c4' }, away: { name: '지리산 울브스', short: '울브스', c: '#c9203c' } };
const NM = { home: ['한도윤', '서강민', '오태양', '문시우', '배준서', '윤하람', '임지호', '노은찬', '강이든', '정서준', '류건우', '조하진'], away: ['백무진', '구본승', '남도현', '차은율', '마재윤', '천유찬', '도시현', '표건호', '엄태산', '하승우', '반지훈', '용석민'] };
const NO = { home: [21, 27, 52, 4, 5, 7, 33, 8, 51, 10, 25, 13], away: [11, 22, 36, 2, 16, 6, 24, 17, 9, 47, 29, 3] };
const own = {};                                                                    // 사람이 바꾼 이름·등번호: own['home:5'] = { name, num }
export const nameOf = (team, i) => own[`${team}:${i}`]?.name || NM[team][i % 12], numOf = (team, i) => own[`${team}:${i}`]?.num ?? NO[team][i % 12];
export const rename = (team, i, o) => { for (const k in own) delete own[k]; if (o) own[`${team}:${i}`] = o; };
