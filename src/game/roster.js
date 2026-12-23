// 처음 두 팀의 이름과 선수 명단(players.js의 KIA, 삼성과 같음). 번호 i: 0~8은 수비 자리 − 1, 9는 지명타자, 10~12는 구원 투수
export const CLUB = { home: { name: 'KIA 타이거즈', short: 'KIA', c: '#c8102e' }, away: { name: '삼성 라이온즈', short: '삼성', c: '#1f5fbf' } };
const NM = { home: ['네일', '한준수', '카스트로', '김선빈', '김도영', '하주석', '박재현', '김호령', '나성범', '박정우', '전상현', '곽도규', '성영탁'], away: ['후라도', '강민호', '디아즈', '류지혁', '전병우', '이재현', '구자욱', '김지찬', '김성윤', '최형우', '이승민', '배찬승', '김재윤'] };
const NO = { home: [40, 25, 26, 3, 5, 30, 15, 27, 47, 1, 51, 0, 65], away: [75, 47, 0, 16, 61, 7, 5, 58, 39, 34, 28, 55, 62] };
const cur = {};                                                                    // 커리어 모드에서 만나는 구단의 명단: cur[팀] = [{ name, num, size }, …]
export const setRoster = (team, L) => { if (L) cur[team] = L; else delete cur[team]; };
const first = (team, i) => ({ name: NM[team][i % 13], num: NO[team][i % 13] }), at = (team, i) => cur[team]?.[i % 13] || first(team, i);
const own = {};                                                                    // 사람이 바꾼 이름·등번호: own['home:5'] = { name, num }
export const born = (team, i, base = false) => { const { name, num } = base ? first(team, i) : at(team, i); return { name, num }; };      // 바꾸기 전의 이름과 등번호. base: 처음 두 팀의 것
export const sizeOf = (team, i) => cur[team]?.[i % 13]?.size ?? null;                 // 몸집(−1 ~ 1). 없으면 null
export const nameOf = (team, i) => own[`${team}:${i}`]?.name || at(team, i).name, numOf = (team, i) => own[`${team}:${i}`]?.num ?? at(team, i).num;
export const rename = (team, i, o) => { for (const k in own) delete own[k]; if (o) own[`${team}:${i}`] = o; };
