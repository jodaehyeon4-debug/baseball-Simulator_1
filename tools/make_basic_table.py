# 기본 과정 판정 테스트 표 100개 → data/tests/basic.json
# 한 줄 = [장, 제목, 조항, 함수, 입력, 기대, 학생용 설명]
import json, os

Z = {"top": 1.05, "bottom": 0.5}   # 테스트용 스트라이크 존 높이(m)

def S(**k): return k              # 상태 줄임말: bases는 [1,0,1]처럼 적음
def out(t, who, how): return {"t": t, "type": "out", "who": who, "how": how}
def reach(t, who, base): return {"t": t, "type": "reach", "who": who, "base": base}
def score(t, who): return {"t": t, "type": "score", "who": who}

rows = [
# ── 1장 경기 구조·포지션 ──
[1, "6번 포지션", "기록 관례(수비 위치 번호)", "position", {"n": 6}, "유격수", "수비 위치는 1~9번 번호로 부르고, 6번은 유격수예요."],
[1, "2번 포지션", "기록 관례(수비 위치 번호)", "position", {"n": 2}, "포수", "2번은 홈플레이트 뒤에 앉는 포수예요."],
[1, "8번 포지션", "기록 관례(수비 위치 번호)", "position", {"n": 8}, "중견수", "8번은 외야 가운데를 지키는 중견수예요."],
[1, "초 공격 팀", "정의: 이닝", "battingTeam", {"half": "top"}, "away", "이닝의 '초'에는 원정 팀이 공격해요."],
[1, "말 공격 팀", "정의: 이닝", "battingTeam", {"half": "bottom"}, "home", "이닝의 '말'에는 홈 팀이 공격해요."],
[1, "3아웃이면 공수 교대", "5.08(a)", "endHalf", {"state": S(inning=3, half="top", outs=3, bases=[1,1,0])},
   {"inning": 3, "half": "bottom", "outs": 0, "bases": [0,0,0]}, "3아웃이 되면 남은 주자는 사라지고 공격과 수비가 바뀌어요."],
[1, "9회초 뒤 홈팀이 앞섬", "7.01", "endHalf", {"state": S(inning=9, half="top", outs=3, score={"away": 2, "home": 3})},
   {"over": True, "result": "home_win"}, "9회초가 끝났을 때 홈팀이 앞서면 9회말은 하지 않아요."],
[1, "9회말 끝내기", "7.01", "resolvePlay",
   {"state": S(inning=9, half="bottom", outs=1, bases=[0,1,0], score={"away": 4, "home": 4}),
    "events": [reach(2.0, "B", 1), score(3.0, 2)]},
   {"runs": 1, "state": {"over": True, "result": "home_walkoff"}}, "9회말에 홈팀이 앞서는 점수가 나면 그 순간 경기가 끝나요."],
[1, "9회말 동점이면 연장", "7.01", "endHalf", {"state": S(inning=9, half="bottom", outs=3, score={"away": 5, "home": 5})},
   {"inning": 10, "half": "top", "over": False}, "9회까지 동점이면 연장전으로 10회초를 시작해요."],
[1, "KBO 정규시즌 11회 동점", "KBO 리그 규정(연장 11회)", "endHalf", {"state": S(inning=11, half="bottom", outs=3, score={"away": 2, "home": 2})},
   {"over": True, "result": "tie"}, "KBO 정규시즌은 11회까지 해도 동점이면 무승부예요."],

# ── 2장 스트라이크 존·볼·스트라이크 ──
[2, "한가운데 공", "정의: 스트라이크 존", "callPitch", {"x": 0, "z": 0.8, "zone": Z, "swung": False}, "strike", "공이 존 한가운데를 지나면 스트라이크예요."],
[2, "높은 공", "정의: 볼", "callPitch", {"x": 0, "z": 1.2, "zone": Z, "swung": False}, "ball", "존보다 높게 지나간 공을 치지 않으면 볼이에요."],
[2, "낮은 공", "정의: 볼", "callPitch", {"x": 0, "z": 0.42, "zone": Z, "swung": False}, "ball", "무릎 아래 존보다 낮은 공은 볼이에요."],
[2, "모서리에 걸친 공", "정의: 스트라이크 존", "callPitch", {"x": 0.24, "z": 0.8, "zone": Z, "swung": False}, "strike", "공의 일부라도 존에 걸치면 스트라이크예요."],
[2, "살짝 빠진 공", "정의: 볼", "callPitch", {"x": 0.26, "z": 0.8, "zone": Z, "swung": False}, "ball", "공 전체가 존 바깥으로 지나가면 볼이에요."],
[2, "바깥 공 헛스윙", "정의: 스트라이크 (a)", "callPitch", {"x": 0.5, "z": 0.8, "zone": Z, "swung": True}, "strike", "존 밖의 공이라도 헛스윙하면 스트라이크예요."],
[2, "가만히 서서 본 스트라이크", "정의: 스트라이크 (b)", "callPitch", {"x": -0.1, "z": 1.0, "zone": Z, "swung": False}, "strike", "치지 않아도 존을 지나면 스트라이크예요."],
[2, "원바운드 공 헛스윙", "정의: 스트라이크 (a)", "callPitch", {"x": 0, "z": 0.3, "zone": Z, "swung": True, "bounced": True}, "strike", "땅에 튄 공이라도 헛스윙하면 스트라이크예요."],
[2, "튀어서 존을 지난 공", "정의: 볼", "callPitch", {"x": 0, "z": 0.6, "zone": Z, "swung": False, "bounced": True}, "ball", "땅에 먼저 닿은 공은 존을 지나도 볼이에요."],
[2, "배트를 멈춘 바깥 공", "정의: 볼", "callPitch", {"x": 0.4, "z": 0.8, "zone": Z, "swung": False}, "ball", "스윙을 멈췄고 존 밖이면 볼이에요."],

# ── 3장 볼카운트·파울 ──
[3, "첫 파울", "정의: 스트라이크 (c)", "applyPitch", {"state": S(), "kind": "foul"}, {"result": "foul", "state": {"strikes": 1}}, "스트라이크가 0~1개일 때 파울은 스트라이크가 돼요."],
[3, "2스트라이크 파울", "정의: 스트라이크 (c)", "applyPitch", {"state": S(balls=1, strikes=2), "kind": "foul"}, {"result": "foul", "state": {"strikes": 2, "outs": 0}}, "2스트라이크 뒤 파울은 카운트가 그대로예요."],
[3, "2스트라이크 번트 파울", "5.09(a)(4)", "applyPitch", {"state": S(balls=1, strikes=2), "kind": "foul_bunt"}, {"result": "strikeout", "state": {"outs": 1, "strikes": 0}}, "2스트라이크에서 번트가 파울이 되면 삼진이에요."],
[3, "1스트라이크 번트 파울", "정의: 스트라이크 (d)", "applyPitch", {"state": S(strikes=1), "kind": "foul_bunt"}, {"result": "foul", "state": {"strikes": 2}}, "번트 파울도 스트라이크로 세요."],
[3, "풀카운트 볼", "5.05(b)(1)", "applyPitch", {"state": S(balls=3, strikes=2), "kind": "ball"}, {"result": "walk", "state": {"bases": [1,0,0], "balls": 0, "strikes": 0}}, "볼이 4개가 되면 볼넷으로 1루에 나가요."],
[3, "2-2 루킹 스트라이크", "5.09(a)(2)", "applyPitch", {"state": S(balls=2, strikes=2), "kind": "strike"}, {"result": "strikeout", "state": {"outs": 1}}, "세 번째 스트라이크를 포수가 잡으면 삼진 아웃이에요."],
[3, "2스트라이크 파울팁", "정의: 파울팁", "applyPitch", {"state": S(strikes=2), "kind": "foul_tip"}, {"result": "strikeout", "state": {"outs": 1}}, "배트에 스친 공을 포수가 바로 잡으면(파울팁) 스트라이크라서 삼진이에요."],
[3, "포수가 못 잡은 파울팁", "정의: 파울팁·파울볼", "applyPitch", {"state": S(strikes=2), "kind": "foul"}, {"result": "foul", "state": {"strikes": 2, "outs": 0}}, "스친 공을 포수가 못 잡으면 그냥 파울이라 카운트가 그대로예요."],
[3, "3-1 헛스윙", "정의: 스트라이크 (a)", "applyPitch", {"state": S(balls=3, strikes=1), "kind": "strike"}, {"result": "strike", "state": {"balls": 3, "strikes": 2}}, "3볼 1스트라이크에서 헛스윙하면 풀카운트(3-2)가 돼요."],
[3, "잡힌 파울 뜬공", "5.09(a)(1)", "battedBall", {"fair": False, "caughtInAir": True}, "batter_out", "파울 지역 뜬공도 땅에 닿기 전에 잡으면 아웃이에요."],

# ── 4장 페어·파울 ──
[4, "외야 페어 지역에 떨어짐", "정의: 페어볼", "fairFoul", {"firstLand": [50, 40]}, "fair", "베이스를 지나 외야에 떨어진 공은 처음 떨어진 곳으로 정해요."],
[4, "외야 파울 지역에 떨어짐", "정의: 파울볼", "fairFoul", {"firstLand": [40, -3]}, "foul", "1루 너머 파울 지역에 처음 떨어지면 파울이에요."],
[4, "파울 폴 맞음", "정의: 페어볼", "fairFoul", {"hitPole": True}, "fair", "파울 폴에 맞으면 페어예요(이름과 달라요!)."],
[4, "내야에서 파울로 굴러 나가 멈춤", "정의: 파울볼", "fairFoul", {"firstLand": [10, 5], "settled": [15, -1]}, "foul", "베이스에 오기 전 파울 지역에서 멈추면 파울이에요."],
[4, "파울 지역에 떨어졌다가 페어로 들어와 멈춤", "정의: 페어볼", "fairFoul", {"firstLand": [12, -1], "settled": [14, 1]}, "fair", "내야 공은 처음 떨어진 곳이 아니라 멈춘 곳으로 정해요."],
[4, "1루 위를 페어로 지나감", "정의: 페어볼", "fairFoul", {"firstLand": [8, 3], "passedBase": "fair"}, "fair", "1루 베이스를 페어 쪽으로 지나가면 그 뒤에 파울로 나가도 페어예요."],
[4, "3루 베이스 맞음", "정의: 페어볼", "fairFoul", {"firstLand": [3, 15], "hitBase": True}, "fair", "베이스는 페어 지역이라 베이스에 맞으면 페어예요."],
[4, "파울 지역에서 수비수가 건드림", "정의: 파울볼", "fairFoul", {"firstLand": [10, 2], "touchedAt": [18, -0.5]}, "foul", "베이스 전에 파울 지역에서 수비수가 닿으면 파울이에요."],
[4, "라인 위에 멈춤", "정의: 페어 지역", "fairFoul", {"firstLand": [5, 0.5], "settled": [10, 0]}, "fair", "파울 라인은 페어 지역이에요. 라인 위면 페어!"],
[4, "바운드 후 펜스 넘어감", "5.05(a)(6)", "awardOverFence", {"fair": True, "bounced": True}, {"award": "ground_rule_double", "bases": 2}, "페어 지역에서 튄 뒤 펜스를 넘으면 홈런이 아니라 2루타예요."],

# ── 5장 삼진·뜬공·땅볼 아웃 ──
[5, "1-2에서 루킹 삼진", "5.09(a)(2)", "applyPitch", {"state": S(balls=1, strikes=2), "kind": "strike"}, {"result": "strikeout", "state": {"outs": 1}}, "세 번째 스트라이크를 잡으면 삼진이에요."],
[5, "페어 뜬공 잡음", "5.09(a)(1)", "battedBall", {"fair": True, "caughtInAir": True}, "batter_out", "뜬공을 땅에 닿기 전에 잡으면 타자 아웃이에요."],
[5, "파울 뜬공 잡음", "5.09(a)(1)", "battedBall", {"fair": False, "caughtInAir": True}, "batter_out", "파울 뜬공을 잡아도 아웃이에요."],
[5, "땅볼, 송구가 먼저", "5.09(a)(10)", "judgeBase", {"forced": True, "ballT": 3.9, "runnerT": 4.1}, "out", "타자보다 공이 1루에 먼저 오면 아웃이에요."],
[5, "땅볼, 타자가 먼저", "5.09(a)(10)", "judgeBase", {"forced": True, "ballT": 4.2, "runnerT": 4.0}, "safe", "타자가 1루를 먼저 밟으면 세이프예요."],
[5, "동시에 도착", "5.09(a)(10)", "judgeBase", {"forced": True, "ballT": 4.0, "runnerT": 4.0}, "safe", "아웃이 되려면 공이 '먼저' 와야 해요. 똑같으면 세이프로 봐요."],
[5, "뜬공을 놓침", "5.09(a)(1)", "battedBall", {"fair": True, "caughtInAir": False}, "in_play", "뜬공을 떨어뜨리면 아웃이 아니고 경기는 계속돼요."],
[5, "1루를 지나쳤다 바로 돌아옴", "5.09(b)(11)", "overrunFirst", {"returnedImmediately": True, "attemptedSecond": False, "taggedOffBase": True}, "safe", "1루는 지나쳐 뛰어도 곧바로 돌아오면 태그돼도 아웃이 아니에요."],
[5, "1루 지나친 뒤 2루로 가려 함", "5.09(b)(11)", "overrunFirst", {"returnedImmediately": False, "attemptedSecond": True, "taggedOffBase": True}, "out", "2루로 가려는 몸짓을 하면 태그로 아웃될 수 있어요."],
[5, "2루 주자만 있을 때 포스 가능한 곳", "정의: 포스 플레이", "forceBases", {"bases": [0,1,0]}, [1], "2루 주자는 밀려나지 않으니 포스 아웃은 1루에서만 돼요."],

# ── 6장 안타·진루·득점 ──
[6, "만루 홈런", "5.05(a)(5)", "homeRun", {"state": S(bases=[1,1,1])}, {"runs": 4, "state": {"bases": [0,0,0]}}, "만루 홈런은 주자 3명과 타자까지 4점이에요."],
[6, "2루 주자, 1루타에 홈인", "5.08(a)", "resolvePlay", {"state": S(bases=[0,1,0]), "events": [reach(1.5, "B", 1), score(4.0, 2)]},
   {"runs": 1, "state": {"bases": [1,0,0]}}, "주자가 홈을 밟으면 1점이에요."],
[6, "1루 주자, 2루타에 3루까지", "5.08(a)", "resolvePlay", {"state": S(bases=[1,0,0]), "events": [reach(5.0, "B", 2), reach(6.0, 1, 3)]},
   {"runs": 0, "state": {"bases": [0,1,1]}}, "2루타면 타자는 2루, 1루 주자는 보통 3루까지 가요."],
[6, "3루타", "5.08(a)", "resolvePlay", {"state": S(), "events": [reach(8.0, "B", 3)]},
   {"runs": 0, "state": {"bases": [0,0,1]}}, "3루까지 가는 안타가 3루타예요."],
[6, "홈 접전, 주자가 먼저", "5.09(b)(4)", "judgeBase", {"forced": False, "tagT": 6.1, "runnerT": 6.0}, "safe", "홈에서는 태그해야 해요. 주자가 먼저 홈을 밟으면 세이프예요."],
[6, "홈 접전, 태그가 먼저", "5.09(b)(4)", "judgeBase", {"forced": False, "tagT": 5.8, "runnerT": 6.0}, "out", "주자가 홈을 밟기 전에 태그되면 아웃이에요."],
[6, "2루타, 1루 주자 홈에서 아웃", "5.08(a)", "resolvePlay", {"state": S(bases=[1,0,0]), "events": [reach(5.0, "B", 2), out(6.0, 1, "tag")]},
   {"runs": 0, "state": {"outs": 1, "bases": [0,1,0]}}, "홈을 밟지 못하고 아웃되면 점수가 없어요."],
[6, "그라운드 룰 더블, 1루 주자", "5.06(b)(4)(F)", "groundRuleDouble", {"state": S(bases=[1,0,0])},
   {"runs": 0, "state": {"bases": [0,1,1]}}, "그라운드 룰 2루타면 1루 주자는 3루까지만 가요(투구 때 있던 루에서 2개)."],
[6, "그라운드 룰 더블, 1·2루 주자", "5.06(b)(4)(F)", "groundRuleDouble", {"state": S(bases=[1,1,0])},
   {"runs": 1, "state": {"bases": [0,1,1]}}, "2루 주자는 2개 루를 더 가서 홈인, 1루 주자는 3루예요."],
[6, "솔로 홈런", "5.05(a)(5)", "homeRun", {"state": S()}, {"runs": 1, "state": {"bases": [0,0,0]}}, "주자가 없을 때 홈런은 1점이에요."],

# ── 7장 볼넷·몸에 맞는 공·밀어내기 ──
[7, "주자 없을 때 볼넷", "5.05(b)(1)", "applyPitch", {"state": S(balls=3), "kind": "ball"}, {"result": "walk", "state": {"bases": [1,0,0]}}, "볼넷이면 타자는 1루로 가요."],
[7, "2루 주자만 있을 때 볼넷", "5.06(b)(3)(A)", "applyPitch", {"state": S(balls=3, strikes=1, bases=[0,1,0]), "kind": "ball"},
   {"result": "walk", "state": {"bases": [1,1,0], "score": {"away": 0, "home": 0}}}, "밀려나지 않는 2루 주자는 그대로 있어요."],
[7, "1·2루에서 볼넷", "5.06(b)(3)(A)", "applyPitch", {"state": S(balls=3, bases=[1,1,0]), "kind": "ball"},
   {"result": "walk", "state": {"bases": [1,1,1]}}, "1루와 2루 주자가 한 칸씩 밀려 만루가 돼요."],
[7, "만루 볼넷(밀어내기)", "5.06(b)(3)(A)", "applyPitch", {"state": S(balls=3, bases=[1,1,1]), "kind": "ball"},
   {"result": "walk", "state": {"bases": [1,1,1], "score": {"away": 1, "home": 0}}}, "만루에서 볼넷이면 3루 주자가 밀려 들어와 1점(밀어내기)."],
[7, "3루 주자만 있을 때 볼넷", "5.06(b)(3)(A)", "applyPitch", {"state": S(balls=3, bases=[0,0,1]), "kind": "ball"},
   {"result": "walk", "state": {"bases": [1,0,1], "score": {"away": 0, "home": 0}}}, "3루 주자는 밀려나지 않으니 그대로예요."],
[7, "1·3루에서 볼넷", "5.06(b)(3)(A)", "applyPitch", {"state": S(balls=3, bases=[1,0,1]), "kind": "ball"},
   {"result": "walk", "state": {"bases": [1,1,1], "score": {"away": 0, "home": 0}}}, "1루 주자만 2루로 밀리고, 3루 주자는 그대로라 만루가 돼요."],
[7, "피하려다 맞은 공", "5.05(b)(2)", "judgeHitByPitch", {"swung": False, "inZone": False, "triedToAvoid": True}, "hbp", "존 밖의 공을 피하려다 맞으면 1루로 가요."],
[7, "존 안에서 맞은 공", "5.05(b)(2)", "judgeHitByPitch", {"swung": False, "inZone": True, "triedToAvoid": True}, "strike", "존 안을 지나는 공에 맞으면 스트라이크예요."],
[7, "스윙하다 맞은 공", "5.05(b)(2)", "judgeHitByPitch", {"swung": True, "inZone": False, "triedToAvoid": False}, "strike", "스윙하다 맞으면 몸에 맞는 공이 아니라 스트라이크예요."],
[7, "만루 몸에 맞는 공", "5.05(b)(2)", "applyPitch", {"state": S(inning=3, half="bottom", bases=[1,1,1]), "kind": "hbp"},
   {"result": "hbp", "state": {"score": {"away": 0, "home": 1}}}, "만루에서 몸에 맞는 공도 밀어내기 1점이에요."],

# ── 8장 포스 아웃 vs 태그 아웃 ──
[8, "1루 주자, 땅볼", "정의: 포스 플레이", "isForced", {"bases": [1,0,0], "runner": 1}, True, "타자가 1루로 오니까 1루 주자는 꼭 2루로 가야 해요(포스)."],
[8, "2루 주자만, 땅볼", "정의: 포스 플레이", "isForced", {"bases": [0,1,0], "runner": 2}, False, "1루가 비어 있으니 2루 주자는 안 가도 돼요 → 태그해야 아웃."],
[8, "1·2루의 2루 주자", "정의: 포스 플레이", "isForced", {"bases": [1,1,0], "runner": 2}, True, "1루 주자에게 밀려 2루 주자도 포스예요."],
[8, "1·3루의 3루 주자", "정의: 포스 플레이", "isForced", {"bases": [1,0,1], "runner": 3}, False, "2루가 비어 있어 3루 주자는 밀리지 않아요."],
[8, "만루의 3루 주자", "정의: 포스 플레이", "isForced", {"bases": [1,1,1], "runner": 3}, True, "만루면 모든 주자가 포스 → 홈에서 베이스만 밟아도 아웃."],
[8, "2루 포스 아웃", "5.09(b)(6)", "judgeBase", {"forced": True, "ballT": 2.0, "runnerT": 2.3}, "out", "포스면 공을 가진 수비수가 베이스를 먼저 밟으면 아웃이에요."],
[8, "태그 상황에서 베이스만 밟음", "5.09(b)(4)", "judgeBase", {"forced": False, "ballT": 2.0, "tagT": None, "runnerT": 3.0}, "safe", "포스가 아니면 베이스를 밟는 것만으로는 아웃이 아니에요. 몸에 태그!"],
[8, "타자가 먼저 1루에서 아웃", "5.09(b)(6) 원주", "isForced", {"bases": [1,0,0], "runner": 1, "opts": {"retired": ["B"]}}, False, "뒤에서 미는 타자가 아웃되면 1루 주자의 포스가 풀려요 → 이제 태그 필요."],
[8, "뜬공이 잡혔을 때 1루 주자", "정의: 포스 플레이", "isForced", {"bases": [1,0,0], "runner": 1, "opts": {"batterRunning": False}}, False, "뜬공이 잡히면 타자가 주자가 아니니 포스가 없어요."],
[8, "1·2루 땅볼, 3루 포스 아웃", "5.09(b)(6)", "judgeBase", {"forced": True, "ballT": 3.1, "runnerT": 3.4}, "out", "2루 주자는 포스라 3루 베이스만 먼저 밟아도 아웃이에요."],

# ── 9장 태그업 ──
[9, "잡은 뒤 출발", "5.09(b)(5)", "tagUp", {"caught": True, "firstTouchT": 3.0, "leaveT": 3.1}, "legal", "뜬공이 잡힌 뒤 출발하면 정상 태그업이에요."],
[9, "잡기 전 출발", "5.09(c)(1)", "tagUp", {"caught": True, "firstTouchT": 3.0, "leaveT": 2.8}, "early", "공이 글러브에 닿기 전에 출발하면 어필로 아웃될 수 있어요."],
[9, "공을 더듬는 사이 출발", "정의: 포구(원주)", "tagUp", {"caught": True, "firstTouchT": 3.0, "leaveT": 3.2}, "legal", "공이 수비수에게 '처음 닿은 순간'부터 출발해도 돼요. 완전히 잡을 때까지 기다리지 않아요."],
[9, "뜬공을 떨어뜨림", "5.09(b)(5)", "tagUp", {"caught": False}, "not_needed", "공이 떨어지면 다시 밟을 필요가 없어요."],
[9, "파울 뜬공 태그업", "5.09(b)(5)", "tagUp", {"caught": True, "firstTouchT": 4.0, "leaveT": 4.0}, "legal", "파울 뜬공이 잡혀도 태그업으로 뛸 수 있어요."],
[9, "희생플라이 홈 접전 세이프", "5.09(b)(4)", "judgeBase", {"forced": False, "tagT": 5.5, "runnerT": 5.3}, "safe", "태그업한 주자가 태그보다 먼저 홈을 밟으면 득점이에요."],
[9, "태그업 주자 홈에서 아웃", "5.09(b)(4)", "judgeBase", {"forced": False, "tagT": 5.0, "runnerT": 5.2}, "out", "태그업 주자는 포스가 아니라서 태그로 잡아요."],
[9, "귀루 전에 1루를 밟음", "5.09(b)(5)", "retouchRace", {"ballAtBaseT": 4.0, "runnerBackT": 4.5}, "out", "뜬공이 잡혔는데 주자가 돌아오기 전에 공이 1루에 오면 아웃이에요."],
[9, "2아웃 뜬공, 미리 홈 밟은 주자", "5.08(a)(1)", "resolvePlay", {"state": S(outs=2, bases=[0,0,1]), "events": [score(2.0, 3), out(3.0, "B", "fly")]},
   {"runs": 0, "state": {"half": "bottom", "outs": 0}}, "2아웃에서 뜬공이 잡히면 3아웃 → 먼저 홈을 밟았어도 점수가 없어요."],
[9, "1아웃 태그업 득점 뒤 1루 주자 아웃", "5.08(a)", "resolvePlay",
   {"state": S(outs=1, bases=[1,0,1]), "events": [out(1.0, "B", "fly"), score(4.0, 3), out(5.0, 1, "retouch")]},
   {"runs": 1, "state": {"half": "bottom"}}, "포스가 아닌 3번째 아웃보다 먼저 홈을 밟은 점수는 인정돼요(타임 플레이)."],

# ── 10장 병살·3아웃 교대 ──
[10, "무사 1루 6-4-3 병살", "정의: 더블 플레이", "resolvePlay", {"state": S(bases=[1,0,0]), "events": [out(2.0, 1, "force"), out(3.0, "B", "batter_before_first")]},
   {"runs": 0, "state": {"outs": 2, "bases": [0,0,0]}}, "2루에서 포스, 1루에서 타자까지 잡으면 아웃 2개(병살)."],
[10, "1사 1루 병살로 이닝 끝", "5.08(a)", "resolvePlay", {"state": S(inning=4, outs=1, bases=[1,0,0]), "events": [out(2.0, 1, "force"), out(3.0, "B", "batter_before_first")]},
   {"state": {"inning": 4, "half": "bottom", "outs": 0}}, "병살로 3아웃이 되면 공수 교대예요."],
[10, "1사 1·3루 병살, 홈 먼저 밟음", "5.08(a)(1)", "resolvePlay",
   {"state": S(outs=1, bases=[1,0,1]), "events": [out(2.0, 1, "force"), score(2.5, 3), out(3.0, "B", "batter_before_first")]},
   {"runs": 0}, "타자가 1루에서 아웃돼 3아웃이면, 그 전에 홈을 밟았어도 점수가 없어요."],
[10, "1사 1·3루, 타자 먼저 아웃 뒤 2루 태그", "5.08(a)", "resolvePlay",
   {"state": S(outs=1, bases=[1,0,1]), "events": [out(1.5, "B", "batter_before_first"), score(2.5, 3), out(3.0, 1, "tag")]},
   {"runs": 1}, "타자가 먼저 아웃되면 1루 주자는 태그 상황 → 태그 전에 홈을 밟은 점수는 인정돼요."],
[10, "무사 2루 땅볼, 포스 가능한 곳", "정의: 포스 플레이", "forceBases", {"bases": [0,1,0]}, [1], "2루 주자는 포스가 아니라 병살하려면 태그가 필요해요."],
[10, "2사에서 아웃", "5.08(a)", "resolvePlay", {"state": S(outs=2, bases=[1,1,0]), "events": [out(3.0, "B", "batter_before_first")]},
   {"runs": 0, "state": {"half": "bottom", "bases": [0,0,0], "outs": 0}}, "2아웃에서 하나 더 잡으면 주자가 있어도 이닝 끝이에요."],
[10, "직선타 뒤 1루 주자 귀루 실패", "5.09(b)(5)", "resolvePlay", {"state": S(bases=[1,0,0]), "events": [out(0.8, "B", "fly"), out(2.5, 1, "retouch")]},
   {"state": {"outs": 2, "bases": [0,0,0]}}, "직선타가 잡혔는데 1루 주자가 못 돌아오면 함께 아웃(병살)이에요."],
[10, "무사 만루 홈-1루 병살", "5.09(b)(6)", "resolvePlay",
   {"state": S(bases=[1,1,1]), "events": [out(2.0, 3, "force"), reach(2.2, 1, 2), reach(2.4, 2, 3), out(3.0, "B", "batter_before_first")]},
   {"runs": 0, "state": {"outs": 2, "bases": [0,1,1]}}, "만루에서 홈 포스 뒤 1루까지 잡으면 점수 없이 2아웃, 2·3루가 돼요."],
[10, "5회초 3아웃", "5.08(a)", "endHalf", {"state": S(inning=5, half="top", outs=3, balls=2, strikes=1)},
   {"inning": 5, "half": "bottom", "outs": 0, "balls": 0, "strikes": 0}, "3아웃이 되면 카운트도 0-0으로 돌아가고 5회말이 시작돼요."],
[10, "5회말 3아웃", "5.08(a)", "endHalf", {"state": S(inning=5, half="bottom", outs=3, score={"away": 1, "home": 0})},
   {"inning": 6, "half": "top", "outs": 0}, "말 공격이 끝나면 다음 회 초가 시작돼요."],
]

counts = {}
cases = []
for ch, title, rule, fn, inp, exp, why in rows:
    counts[ch] = counts.get(ch, 0) + 1
    cases.append({"id": f"B{ch:02d}-{counts[ch]:02d}", "course": "basic", "chapter": ch,
                  "title": title, "rule": rule, "fn": fn, "input": inp, "expect": exp, "explain": why})

assert len(cases) == 100, len(cases)
assert all(v == 10 for v in counts.values()), counts
out_path = os.path.join(os.path.dirname(__file__), "..", "data", "tests", "basic.json")
with open(out_path, "w", encoding="utf-8") as f:
    json.dump({"version": "0.1", "basis": "공식야구규칙(KBO, OBR 조항 번호) + 2026 KBO 리그 규정",
               "cases": cases}, f, ensure_ascii=False, indent=1)
print("wrote", len(cases))
