'use strict';
// 라스트 존 3D — 모든 조정 값은 이 파일에서 바꾼다. (단위: 미터, 초)
window.LZ = window.LZ || {};
LZ.CFG = {
  WORLD: 400, ISLAND: 150, PLAYERS: 16, BODY: .45, SPEED: 5.2,
  // 무기: 피해, 연사 간격, 탄창, 장전 시간, 퍼짐(라디안), 탄속(m/s), 사거리(m), 탄 종류, 산탄 수, 반동(카메라 흔들림), 모양 색
  GUNS: {
    pistol:  { name: '권총',     dmg: 19, rate: .26,  mag: 12, rel: 1.2, spread: .05,  speed: 95,  range: 45,  ammo: 'light', pellets: 1, kick: .15, color: 0x8a8f96 },
    smg:     { name: '기관단총', dmg: 13, rate: .075, mag: 30, rel: 1.8, spread: .10,  speed: 100, range: 40,  ammo: 'light', pellets: 1, kick: .12, color: 0x4d6c8a },
    shotgun: { name: '산탄총',   dmg: 12, rate: .85,  mag: 5,  rel: 2.3, spread: .26,  speed: 85,  range: 22,  ammo: 'shell', pellets: 8, kick: .55, color: 0x8a5a36 },
    rifle:   { name: '돌격소총', dmg: 23, rate: .115, mag: 30, rel: 2.1, spread: .045, speed: 125, range: 70,  ammo: 'heavy', pellets: 1, kick: .22, color: 0x5b7046 },
    sniper:  { name: '저격소총', dmg: 78, rate: 1.3,  mag: 5,  rel: 2.6, spread: .006, speed: 190, range: 130, ammo: 'heavy', pellets: 1, kick: .8,  color: 0x6e6248 }
  },
  GUN_RANK: { pistol: 1, smg: 2, shotgun: 2, rifle: 3, sniper: 3 },
  AMMO_NAME: { light: '경량탄', heavy: '중량탄', shell: '산탄' },
  ARMOR: [null, { red: .3, hp: 100, name: '방탄조끼 1' }, { red: .4, hp: 150, name: '방탄조끼 2' }, { red: .55, hp: 200, name: '방탄조끼 3' }],
  ARMOR_COLOR: [0, 0x7fb6e6, 0xa27fe6, 0xe6b34d],
  MEDS: { band: { name: '붕대', t: 2.6, heal: 15, cap: 75, max: 10 }, kit: { name: '구급상자', t: 5.5, heal: 100, cap: 100, max: 3 }, drink: { name: '에너지 음료', t: 3, boost: 45, max: 4 } },
  // 자기장: [대기, 축소 시간, 다음 반지름, 초당 피해]
  ZONES: [[30, 25, 100, .7], [24, 20, 56, 1.4], [20, 18, 30, 3], [16, 15, 12, 6], [12, 15, 0, 10]],
  ZONE_START: 215,
  PLANE: { dur: 20, alt: 60 }, CHUTE: 5,
  // 보급 상자: 투하 시각(착지 뒤 초가 아니라 판 시작 후 초), 수송기 속도, 투하 높이, 낙하 속도(m/s), 연기 시간, 들어 있는 총(+3단계 조끼·구급상자·음료·중량탄)
  AIRDROP: { times: [95, 185], planeSpeed: 38, alt: 55, fall: 5.5, smokeTime: 90, gun: 'sniper' },
  // 폭격 구역: 첫 시각, 다음까지 간격, 반지름, 경고 시간, 폭격 시간, 초당 포탄 수, 폭발 반경·피해, 이 단계부터는 없음
  REDZONE: { first: 75, every: [70, 110], radius: 20, warn: 7, dur: 8, rate: 3.2, blast: 3.4, dmg: 65, lastPhase: 3 },
  // 탈것(사륜 버기): 대수, 내구도, 최고 속도(m/s), 가속, 브레이크, 굴림 저항, 공기 저항, 회전, 몸체 반지름, 타는 거리, 물에서 속도, 후진 속도,
  //   부딪힘 피해가 시작되는 속도·배수(차/운전자), 치이기 최소 속도·배수, 폭발 반경·피해, 색
  VEHICLES: { count: 8, hp: 220, maxSpeed: 19, accel: 8.5, brake: 16, roll: 2.2, drag: .16, turn: 1.75, radius: 1.45, enter: 3.2, waterSpeed: 3, reverse: 6,
    crashMin: 7, crashDmg: 4, crashHurt: 1.1, runMin: 5, runDmg: 3.2, blast: 6, blastDmg: 75, colors: [0xc8553d, 0x3f7cac, 0xd9a441, 0x5f8f55, 0x8a6db0, 0xe07b39] },
  // 난이도: 봇 조준 흔들림, 반응 시간, 시야, 체력 배수
  // aim: 조준 오차 최대(라디안, 0.4~0.9초마다 새로 정함), rate: 발사 간격 배수(클수록 느리게 쏨)
  DIFF: [{ name: '쉬움', aim: .3, react: [.85, 1.35], see: 38, rate: 1.6 }, { name: '보통', aim: .2, react: [.5, .9], see: 46, rate: 1.35 }, { name: '어려움', aim: .07, react: [.22, .48], see: 56, rate: 1 }],
  // 봇 성격: 선호 거리 배수, 시야 보너스, 놓친 적 포기 확률/초, 자리 지키기
  STYLES: { rush: { name: '돌격형', range: .55, see: -5, chase: .08, hold: 0 }, balanced: { name: '균형형', range: 1, see: 0, chase: .3, hold: 0 }, camper: { name: '잠복형', range: 1.45, see: 12, chase: 1.2, hold: .75 } },
  PREF_RANGE: { pistol: 18, smg: 14, shotgun: 8, rifle: 28, sniper: 50 },
  NAMES: ['여우발', '번개손', '모래바람', '검은참새', '은빛늑대', '조용한곰', '파도타기', '새벽별', '돌풍', '붉은매', '야간비행', '구름사냥', '강철토끼', '숲그림자', '들고양이', '먼지폭풍', '푸른칼날', '얼음눈'],
  UNIFORMS: [0xc0654a, 0x5f8f74, 0xc9a65a, 0x7a6a9c, 0x4f86a8, 0xb86b3c, 0x8b7d70, 0x6f8f55, 0xa98457, 0x56789a, 0xb5a14a, 0x9a6070],
  // 화질: 높음은 그림자·안티에일리어싱·높은 해상도, 낮음은 끔
  QUALITY: { high: { shadow: 2048, pixel: 1.5, aa: true, fx: 1 }, low: { shadow: 0, pixel: 1, aa: false, fx: .5 } },
  // 화면 색: 영화식 톤 매핑 사용 여부와 노출(밝기), 빛 세기 배수, 하늘 위·중간 색, 안개(지평선) 색
  LOOK: { tone: false, exposure: 1.25, light: 1, skyTop: 0x3f78c4, skyMid: 0x7fb0dd, fog: 0x93bcd8 },
  CAM: { height: 11.5, back: 8.5, sniperMul: 1.45, airMul: 1.8, carMul: 1.45 }
};
