# 쓰인 자료와 사용 조건 (Third-party notices)

이 게임은 학교에서 야구 규칙을 배우려고 만든 **비상업 학습용** 게임입니다. 한국야구위원회(KBO)나 구단, 선수가 만들거나 후원하거나 허락한 것이 아니며, 상업적으로 배포하지 않습니다.

- 구단과 선수의 이름, 등번호, 2026시즌 기록은 사실을 옮긴 것입니다. 출처: MyKBO Stats(https://mykbostats.com)의 구단별 2026시즌 명단. 구단마다 17명만 골랐고 시즌 끝의 명단과 다를 수 있습니다.
- 해외 진출에 나오는 메이저리그 10구단과 일본 8구단의 이름과 2026시즌 기록 출처: Baseball-Reference(https://www.baseball-reference.com), NPB(https://npb.jp/bis/eng/2026/stats/). 등번호 일부와 투수의 폼, 빠르기, 구종은 게임에 맞춰 정한 것이라 실제와 다를 수 있습니다. 구단의 로고와 실제 구장은 쓰지 않았습니다.
- 커리어 모드의 통산 순위 출처: 영어 위키백과의 KBO 통산 기록 목록. 도루와 삼진은 2026시즌, 나머지는 2025시즌까지입니다.
- 선수의 솜씨는 위 기록으로 셈한 것이고, 투구 폼과 구종, 구속, 약한 공은 게임에 맞춰 정한 것이라 실제와 다릅니다. 경기 결과, 이야기, 라이벌, 광고판은 모두 지어낸 것입니다.
- 구단의 로고, 마크, 유니폼 도안과 실제 구장의 이름, 모습은 쓰지 않았습니다. 가슴과 모자의 글씨는 공개 글꼴로 이름만 적은 것입니다.
- 이름이 실린 분이나 구단이 원하면 바로 내리거나 바꿉니다.

## 1. 동작: 비영리 조건이 있습니다

투구, 타격, 송구 동작은 **The OpenBiomechanics Project**의 모션 캡처 자료를 우리 뼈대에 맞게 옮기고 자르고 이어 붙여 만들었습니다.

- 출처: "The OpenBiomechanics Project (OBP)", Driveline Baseball Research and Development, Kyle Boddy. https://github.com/drivelineresearch/openbiomechanics , https://openbiomechanics.org
- 사용 조건: Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International (CC BY-NC-SA 4.0). https://creativecommons.org/licenses/by-nc-sa/4.0/
- 바꾼 점: 마커 자료를 60개 뼈의 회전으로 바꾸고, 길이와 속도를 고치고, 왼손잡이용으로 뒤집고, 손으로 짠 동작과 합쳤습니다. (Changes were made.)
- 그래서 이 자료로 만든 `assets/pro/anim.bin`에도 **같은 조건(CC BY-NC-SA 4.0)** 이 붙습니다. 출처를 밝혀야 하고, 돈을 버는 일에는 쓸 수 없으며, 고쳐서 나눌 때에도 같은 조건을 붙여야 합니다.
- 원저작자가 덧붙인 조건: "Any employee or contractor employed by, associated with, or a significant shareholder of a professional sports organization or financial analysis firm is forbidden to use The OpenBiomechanics Project data for any use whatsoever."

달리기, 걷기, 옆걸음 등은 **CMU Graphics Lab Motion Capture Database**를 썼습니다.

- "The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217."

다이빙, 슬라이딩, 태그, 심판의 판정 동작 등은 이 저장소에서 직접 짰습니다(`tools/moves/moves.mjs`).

## 2. 몸

사람의 몸은 **MakeHuman**의 기본 몸과 뼈대(CC0 1.0)에서 시작했습니다. http://www.makehumancommunity.org
유니폼, 모자, 글러브, 보호대, 방망이, 공, 야구장, 하늘은 이 저장소의 프로그램(`blender/pro/`)으로 만들었습니다.

## 3. 소리

방망이, 글러브, 발, 흙, 오르간 소리는 `tools/sound/make.py`로 합성하고, 다음 녹음(모두 CC0 1.0)을 얇게 겹쳤습니다.

- Kenney, "RPG Audio", "Impact Sounds". https://kenney.nl
- rubberduck, "100 CC0 SFX #2". https://opengameart.org

관중의 웅성거림, 함성, 탄식, 박수는 `tools/sound/crowd.py`로, 응원가는 경기 중에 `src/game/song.js`와 `src/game/choir.js`로 합성합니다. 녹음을 쓰지 않았고, 실제 구단의 응원가도 쓰지 않았습니다.

중계석의 캐스터와 해설위원은 지어낸 인물이고, 목소리는 인공지능으로 더빙한 것입니다(2026-12-27, `tools/sound/dub.py`로 묶음). 실제 인물의 목소리를 흉내 내지 않도록 맡겼습니다. 그 전에는 Supertone의 Supertonic 3(OpenRAIL-M) 기본 목소리를 썼습니다(`tools/sound/voice.py`).

심판의 목소리도 같은 날 인공지능으로 더빙했습니다. 규칙 교실의 해설은 ElevenLabs로 만든 합성 음성입니다. 실제 인물의 목소리가 아닙니다.

## 4. 글꼴

사용 조건의 전문은 `assets/pro/font/LICENSE.txt`에 있습니다.

| 글꼴 | 저작권 | 조건 |
|---|---|---|
| SUIT | Copyright (c) 2022, SUNN | SIL Open Font License 1.1 |
| Black Han Sans(검은고딕) | Copyright 2015 The Black Han Sans Project Authors | SIL Open Font License 1.1 |
| Barlow Condensed | Copyright 2017 The Barlow Project Authors | SIL Open Font License 1.1 |
| Graduate | Copyright (c) 2012, Eduardo Tunni | SIL Open Font License 1.1 |
| Yellowtail | Copyright (c) 2011, Brian J. Bonislawsky DBA Astigmatic | Apache License 2.0 |

## 5. 프로그램

three.js r187, MIT License. 전문은 `vendor/three/LICENSE`에 있습니다.
