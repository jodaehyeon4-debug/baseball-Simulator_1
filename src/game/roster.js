// 가상 구단 두 팀의 이름과 선수 명단. 번호 i: 0~8은 수비 자리 − 1, 9는 지명타자, 10~12는 구원 투수
export const CLUB = { home: { name: '섬진강 웨이브스', short: '웨이브스', c: '#2b57c4' }, away: { name: '지리산 울브스', short: '울브스', c: '#c9203c' } };
const NM = { home: ['차동혁', '마대근', '곽경태', '민상훈', '방재혁', '서정훈', '조광현', '임동욱', '남건욱', '도철웅', '하성묵', '편승재', '양기준'], away: ['백승혁', '오철민', '우성곤', '천재현', '석민기', '공태웅', '변상우', '신정민', '육근호', '엄태식', '황인철', '지대영', '선우혁'] };
const NO = { home: [21, 27, 52, 4, 5, 7, 33, 8, 51, 10, 25, 13, 61], away: [11, 22, 36, 2, 16, 6, 24, 17, 9, 47, 29, 3, 55] };
const cur = {};                                                                    // 커리어 모드에서 만나는 구단의 명단: cur[팀] = [{ name, num, size }, …]
export const setRoster = (team, L) => { if (L) cur[team] = L; else delete cur[team]; };
const first = (team, i) => ({ name: NM[team][i % 13], num: NO[team][i % 13] }), at = (team, i) => cur[team]?.[i % 13] || first(team, i);
const own = {};                                                                    // 사람이 바꾼 이름·등번호: own['home:5'] = { name, num }
export const born = (team, i, base = false) => { const { name, num } = base ? first(team, i) : at(team, i); return { name, num }; };      // 바꾸기 전의 이름과 등번호. base: 처음 두 팀의 것
export const sizeOf = (team, i) => cur[team]?.[i % 13]?.size ?? null;                 // 몸집(−1 ~ 1). 없으면 null
export const nameOf = (team, i) => own[`${team}:${i}`]?.name || at(team, i).name, numOf = (team, i) => own[`${team}:${i}`]?.num ?? at(team, i).num;
export const rename = (team, i, o) => { for (const k in own) delete own[k]; if (o) own[`${team}:${i}`] = o; };
