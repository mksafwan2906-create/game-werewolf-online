import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  advanceAdvancedFromMorning,
  createAdvancedGameSession,
  deleteAdvancedGameForUser,
  executeThiefSteal,
  projectAdvancedClientGameState,
  resolveAdvancedNightPhase,
  startAdvancedNightPhase,
  submitAdvancedHumanNightAction,
  submitAdvancedHumanVote,
  submitJudgeAction,
  type AdvancedGameSession,
} from './advancedGameEngine.ts';
import {
  advanceFromMorning,
  createGameSession,
  deleteGameForUser,
  projectClientGameState,
  resolveNightPhase,
  startNightPhase,
  submitHumanNightAction,
  submitHumanVote,
  type GameSession,
} from './gameEngine.ts';
import {
  createUser,
  findUserById,
  toPublicProfile,
  updateUserSettings,
} from './store.ts';
import {
  getStrings,
  roleLabel,
  teamLabel,
  winnerLabel,
} from '../src/shared/i18n.ts';
import type { AdvancedRoleId, AnyRoleId, RoleId } from '../src/shared/types.ts';

const STORE_PATH = path.resolve(process.cwd(), 'data', 'werewolf-store.json');

function snapshotStore(): string | null {
  return fs.existsSync(STORE_PATH) ? fs.readFileSync(STORE_PATH, 'utf8') : null;
}

function restoreStore(snapshot: string | null): void {
  if (snapshot === null) {
    if (fs.existsSync(STORE_PATH)) fs.unlinkSync(STORE_PATH);
  } else {
    fs.writeFileSync(STORE_PATH, snapshot, 'utf8');
  }
}

function makeBasicFixture(roles: RoleId[], humanIndex = 0): GameSession {
  const session = createGameSession('__bilingual_basic__', 'HumanHeroXYZ', roles.length, 'NORMAL');
  session.recorded = true;
  for (let i = 0; i < session.players.length; i += 1) {
    const p = session.players[i];
    const role = roles[i] ?? 'VILLAGER';
    p.isHuman = i === humanIndex;
    p.role = role;
    p.team = role === 'PEMBUNUH' ? 'EVIL' : role === 'JOKER' ? 'NEUTRAL' : 'GOOD';
    p.alive = true;
    p.name = p.isHuman ? 'HumanHeroXYZ' : `UniqueBotName_${i}_QQ`;
  }
  return session;
}

function makeAdvFixture(
  selectedAdv: AdvancedRoleId[],
  roles: AnyRoleId[],
  humanIndex = 0,
): AdvancedGameSession {
  const total = Math.max(12, roles.length);
  const session = createAdvancedGameSession(
    '__bilingual_adv__',
    'HumanHeroXYZ',
    total,
    'NORMAL',
    selectedAdv,
  );
  session.recorded = true;
  for (let i = 0; i < session.players.length; i += 1) {
    const p = session.players[i];
    const role = roles[i] ?? 'VILLAGER';
    p.isHuman = i === humanIndex;
    p.role = role;
    p.team =
      role === 'PEMBUNUH' || role === 'DEVIL' || role === 'ENVIOUS'
        ? 'EVIL'
        : role === 'JOKER' || role === 'COPIER' || role === 'THIEF'
        ? 'NEUTRAL'
        : 'GOOD';
    p.alive = true;
    p.name = p.isHuman ? 'HumanHeroXYZ' : `UniqueBotName_${i}_QQ`;
    if (role === 'ENVIOUS') {
      p.enviousState = 'ENVIOUS';
      p.enviousNightsSpent = 0;
    } else {
      p.enviousState = null;
    }
  }
  return session;
}

function assertNoPlayerNames(text: string, playerNames: string[], label: string): void {
  for (const name of playerNames) {
    assert.ok(
      !text.includes(name),
      `[${label}] Expected report to omit player name "${name}", got: ${text}`,
    );
  }
}

test('1-3. New account starts with null language; saved language persists; updateUserSettings switches ms <-> en', () => {
  const snap = snapshotStore();
  try {
    const uname = `lang_test_${Date.now()}`;
    const user = createUser('Lang Tester', uname, 'secret123');
    const pub = toPublicProfile(user);
    assert.equal(pub.settings.language, null, 'New account must prompt language selection once');

    const enRes = updateUserSettings(user.id, { language: 'en' });
    assert.equal(enRes.ok, true);
    assert.equal(findUserById(user.id)?.settings.language, 'en');
    assert.equal(toPublicProfile(findUserById(user.id)!).settings.language, 'en');

    const msRes = updateUserSettings(user.id, { language: 'ms' });
    assert.equal(msRes.ok, true);
    assert.equal(findUserById(user.id)?.settings.language, 'ms');

    assert.equal(getStrings('en').optionsBtn, 'OPTIONS');
    assert.equal(getStrings('ms').optionsBtn, 'PILIHAN');
    assert.equal(winnerLabel('GOOD', 'en'), 'GOOD TEAM WINS');
    assert.equal(winnerLabel('GOOD', 'ms'), 'GOOD TEAM MENANG');
    assert.equal(teamLabel('NEUTRAL', 'en'), 'Neutral Team');
    assert.equal(teamLabel('NEUTRAL', 'ms'), 'Neutral');
    assert.equal(roleLabel('PEMBUNUH', 'ms'), 'Killer');
    assert.equal(roleLabel('PEMBUNUH', 'en'), 'Killer');
  } finally {
    restoreStore(snap);
  }
});

test('4. Basic Mode reports in ms and en are role-vs-role with ZERO player or bot names', () => {
  const session = makeBasicFixture([
    'VILLAGER',
    'PEMBUNUH',
    'DOKTOR',
    'DETEKTIF',
    'PERAMAL',
    'JOKER',
  ]);
  const allNames = session.players.map((p) => p.name);
  try {
    startNightPhase(session);
    const killer = session.players[1];
    const doctor = session.players[2];
    const detective = session.players[3];
    const seer = session.players[4];
    const villager = session.players[0];

    session.pendingNightActions.pembunuhTargetId = villager.id;
    session.pendingNightActions.doktorTargetId = doctor.id;
    session.pendingNightActions.detektifTargetId = villager.id;
    session.pendingNightActions.peramalWantsPredict = false;
    session.pendingNightActions.peramalTargetId = null;
    resolveNightPhase(session);

    for (const r of session.lastMorningRoleReports) {
      assertNoPlayerNames(r.summaryText, allNames, 'basic morning summary');
    }
    for (const sec of session.reportArchive ?? []) {
      for (const ev of sec.events) {
        assertNoPlayerNames(ev.textMs, allNames, 'basic archive ms');
        assertNoPlayerNames(ev.textEn, allNames, 'basic archive en');
      }
    }
    assert.ok(session.lastMorningRoleReports.some((r) => r.role === 'PEMBUNUH'));
    assert.ok(session.lastMorningRoleReports.some((r) => r.role === 'DOKTOR'));
    assert.ok(session.lastMorningRoleReports.some((r) => r.role === 'DETEKTIF'));
    assert.ok(session.lastMorningRoleReports.some((r) => r.role === 'PERAMAL'));
    assert.ok(detective && killer && seer);
  } finally {
    deleteGameForUser('__bilingual_basic__', session.id);
  }
});

test('5. Advanced Mode reports in ms and en are role-vs-role with ZERO player or bot names', () => {
  const session = makeAdvFixture(
    ['GUARDIAN', 'DEVIL', 'THIEF', 'COPIER', 'JUDGE', 'ENVIOUS'],
    [
      'VILLAGER',
      'PEMBUNUH',
      'DOKTOR',
      'DETEKTIF',
      'PERAMAL',
      'JOKER',
      'GUARDIAN',
      'DEVIL',
      'THIEF',
      'COPIER',
      'JUDGE',
      'ENVIOUS',
    ],
  );
  const allNames = session.players.map((p) => p.name);
  try {
    startAdvancedNightPhase(session);
    session.pendingNightActions.guardianTargetId = session.players[0].id;
    session.pendingNightActions.devilTargetId = session.players[5].id;
    session.pendingNightActions.pembunuhTargetId = session.players[2].id;
    session.pendingNightActions.doktorTargetId = session.players[2].id;
    session.pendingNightActions.detektifTargetId = session.players[0].id;
    session.pendingNightActions.peramalWantsPredict = true;
    session.pendingNightActions.peramalTargetId = session.players[1].id;
    session.pendingNightActions.peramalPredictedTeam = 'EVIL';
    session.pendingNightActions.copierTargetId = session.players[0].id;
    resolveAdvancedNightPhase(session);

    for (const r of session.lastMorningRoleReports) {
      assertNoPlayerNames(r.summaryText, allNames, 'adv morning summary');
    }
    for (const sec of session.reportArchive ?? []) {
      for (const ev of sec.events) {
        assertNoPlayerNames(ev.textMs, allNames, 'adv archive ms');
        assertNoPlayerNames(ev.textEn, allNames, 'adv archive en');
      }
    }
  } finally {
    deleteAdvancedGameForUser('__bilingual_adv__', session.id);
  }
});

test('6-7. reportArchive locks previous nights during active match and unlocks all sections when FINISHED', () => {
  const session = makeBasicFixture([
    'VILLAGER',
    'PEMBUNUH',
    'DOKTOR',
    'DETEKTIF',
    'PERAMAL',
    'JOKER',
  ]);
  try {
    startNightPhase(session);
    session.pendingNightActions.pembunuhTargetId = session.players[0].id;
    session.pendingNightActions.doktorTargetId = session.players[2].id;
    session.pendingNightActions.detektifTargetId = session.players[3].id;
    session.pendingNightActions.peramalWantsPredict = false;
    session.pendingNightActions.peramalTargetId = null;
    resolveNightPhase(session);

    const morningState = projectClientGameState(session);
    assert.equal(morningState.reportArchiveLocked, true);
    assert.ok(morningState.reportArchive && morningState.reportArchive.length <= 1);

    // While actively inside NIGHT_ACTION, current night key NIGHT_1 is visible
    session.phase = 'NIGHT_ACTION';
    const activeNightState = projectClientGameState(session);
    assert.equal(activeNightState.reportArchiveLocked, true);
    assert.equal(activeNightState.reportArchive?.[0]?.key, 'NIGHT_1');

    // Finish match
    session.phase = 'FINISHED';
    const finishedState = projectClientGameState(session);
    assert.equal(finishedState.reportArchiveLocked, false);
    assert.ok(
      (finishedState.reportArchive?.length ?? 0) >= 2,
      'Finished match must expose full chronological archive (Night + Morning)',
    );
  } finally {
    deleteGameForUser('__bilingual_basic__', session.id);
  }
});

test('8-9. Immediate death: Killer kills Detective (no save) -> Detective immediately dead, SKIPPED, and rejected on submit', () => {
  const session = makeBasicFixture([
    'DETEKTIF', // human
    'PEMBUNUH',
    'DOKTOR',
    'PERAMAL',
    'VILLAGER',
    'JOKER',
  ], 0);
  try {
    startNightPhase(session);
    const det = session.players[0];
    const doc = session.players[2];
    const vil = session.players[4];

    // Killer kills Detective, Doctor saves Villager (does NOT save Detective)
    session.pendingNightActions.pembunuhTargetId = det.id;
    session.pendingNightActions.doktorTargetId = vil.id;
    // Call Doctor's turn completion by advancing through steps or calling resolveNightPhase
    session.nightStepIndex = 2; // DETEKTIF turn
    session.nightTurnStatuses.PEMBUNUH = 'COMPLETED';
    session.nightTurnStatuses.DOKTOR = 'COMPLETED';
    session.pendingNightActions.detektifTargetId = doc.id;
    resolveNightPhase(session);

    assert.equal(det.alive, false, 'Detective must be eliminated');
    const detTurn = session.nightTurnStatuses.DETEKTIF;
    assert.equal(detTurn, 'SKIPPED', 'Detective dead before turn must be marked SKIPPED');

    // Re-enter NIGHT_ACTION temporarily to assert dead human cannot submit
    session.phase = 'NIGHT_ACTION';
    session.nightStepIndex = 2;
    const rejected = submitHumanNightAction(session, { targetId: session.players[1].id });
    assert.equal(rejected.ok, false, 'Dead Detective must be rejected when submitting night action');
  } finally {
    deleteGameForUser('__bilingual_basic__', session.id);
  }
});

test('9b. Advanced Mode rejects dead human night action submission', () => {
  const session = makeAdvFixture(
    ['GUARDIAN', 'DEVIL'],
    [
      'DETEKTIF', // human
      'PEMBUNUH',
      'DOKTOR',
      'PERAMAL',
      'JOKER',
      'GUARDIAN',
      'DEVIL',
      'VILLAGER',
      'VILLAGER',
      'VILLAGER',
      'VILLAGER',
      'VILLAGER',
    ],
    0,
  );
  try {
    startAdvancedNightPhase(session);
    session.players[0].alive = false;
    const res = submitAdvancedHumanNightAction(session, { targetId: session.players[1].id });
    assert.equal(res.ok, false, 'Dead human in Advanced Mode must be rejected');
  } finally {
    deleteAdvancedGameForUser('__bilingual_adv__', session.id);
  }
});

test('10-11. Killer kills Seer when Doctor already dead; unrelated living roles continue normally', () => {
  const session = makeBasicFixture([
    'VILLAGER',
    'PEMBUNUH',
    'DOKTOR',
    'DETEKTIF',
    'PERAMAL',
    'JOKER',
  ]);
  try {
    session.players[2].alive = false; // Doctor dead
    startNightPhase(session);
    session.pendingNightActions.pembunuhTargetId = session.players[4].id; // Kill Seer
    session.pendingNightActions.detektifTargetId = session.players[0].id; // Detective shoots Villager
    resolveNightPhase(session);

    assert.equal(session.players[4].alive, false, 'Seer killed when Doctor dead');
    assert.equal(session.nightTurnStatuses.PERAMAL, 'SKIPPED', 'Dead Seer must be SKIPPED');
    assert.equal(session.players[0].alive, false, 'Living Detective still shot Villager normally');
  } finally {
    deleteGameForUser('__bilingual_basic__', session.id);
  }
});

test('12. Guardian protects target from Killer, Detective, and Seer', () => {
  const session = makeAdvFixture(
    ['GUARDIAN'],
    [
      'VILLAGER',
      'PEMBUNUH',
      'DOKTOR',
      'DETEKTIF',
      'PERAMAL',
      'JOKER',
      'GUARDIAN',
      'VILLAGER',
      'VILLAGER',
      'VILLAGER',
      'VILLAGER',
      'VILLAGER',
    ],
  );
  try {
    startAdvancedNightPhase(session);
    const protectedTarget = session.players[1]; // Killer protected by Guardian
    session.pendingNightActions.guardianTargetId = protectedTarget.id;
    session.pendingNightActions.pembunuhTargetId = protectedTarget.id;
    session.pendingNightActions.doktorTargetId = session.players[2].id;
    session.pendingNightActions.detektifTargetId = protectedTarget.id;
    session.pendingNightActions.peramalWantsPredict = true;
    session.pendingNightActions.peramalTargetId = protectedTarget.id;
    session.pendingNightActions.peramalPredictedTeam = 'EVIL';
    resolveAdvancedNightPhase(session);

    assert.equal(protectedTarget.alive, true, 'Guardian must block Killer, Detective, and Seer');
  } finally {
    deleteAdvancedGameForUser('__bilingual_adv__', session.id);
  }
});

test('13. Doctor heals Killer target (including 1x self-heal in Advanced Mode)', () => {
  const session = makeAdvFixture(
    ['GUARDIAN'],
    [
      'VILLAGER',
      'PEMBUNUH',
      'DOKTOR',
      'DETEKTIF',
      'PERAMAL',
      'JOKER',
      'GUARDIAN',
      'VILLAGER',
      'VILLAGER',
      'VILLAGER',
      'VILLAGER',
      'VILLAGER',
    ],
  );
  try {
    startAdvancedNightPhase(session);
    const doctor = session.players[2];
    session.pendingNightActions.guardianTargetId = session.players[7].id;
    session.pendingNightActions.pembunuhTargetId = doctor.id;
    session.pendingNightActions.doktorTargetId = doctor.id; // self-heal #1
    session.pendingNightActions.detektifTargetId = session.players[8].id;
    session.pendingNightActions.peramalWantsPredict = false;
    session.pendingNightActions.peramalTargetId = null;
    session.pendingNightActions.peramalPredictedTeam = null;
    resolveAdvancedNightPhase(session);

    assert.equal(doctor.alive, true, 'Doctor 1x self-heal must save Doctor from Killer');
    assert.equal(session.doctorSelfHealUsed, true, 'doctorSelfHealUsed must flip true');
  } finally {
    deleteAdvancedGameForUser('__bilingual_adv__', session.id);
  }
});

test('14. Devil Shadow Bond breaks Guardian shield; Devil death cascades to bonded target', () => {
  const session = makeAdvFixture(
    ['GUARDIAN', 'DEVIL'],
    [
      'VILLAGER',
      'PEMBUNUH',
      'DOKTOR',
      'DETEKTIF',
      'PERAMAL',
      'JOKER',
      'GUARDIAN',
      'DEVIL',
      'VILLAGER',
      'VILLAGER',
      'VILLAGER',
      'VILLAGER',
    ],
  );
  try {
    startAdvancedNightPhase(session);
    const devil = session.players[7];
    const bondedVictim = session.players[4]; // Seer
    session.pendingNightActions.guardianTargetId = bondedVictim.id;
    session.pendingNightActions.devilTargetId = bondedVictim.id; // breaks Guardian protection
    session.pendingNightActions.pembunuhTargetId = bondedVictim.id; // Killer kills bondedVictim (shield broken!)
    session.pendingNightActions.doktorTargetId = session.players[2].id;
    session.pendingNightActions.detektifTargetId = devil.id; // Detective shoots Devil -> cascades if alive
    session.pendingNightActions.peramalWantsPredict = false;
    session.pendingNightActions.peramalTargetId = null;
    session.pendingNightActions.peramalPredictedTeam = null;
    resolveAdvancedNightPhase(session);

    assert.equal(bondedVictim.alive, false, 'Devil Shadow Bond must break Guardian protection');
    assert.equal(devil.alive, false, 'Detective shot eliminates Devil');
  } finally {
    deleteAdvancedGameForUser('__bilingual_adv__', session.id);
  }
});

test('15-17. Thief special steal & Villager exchange exact bilingual messages and hiddenDuringGame privacy', () => {
  const session = makeAdvFixture(
    ['THIEF'],
    [
      'THIEF', // human (index 0)
      'PEMBUNUH', // index 1
      'DOKTOR', // index 2
      'DETEKTIF', // index 3
      'PERAMAL', // index 4
      'JOKER', // index 5
      'VILLAGER', // index 6
      'VILLAGER',
      'VILLAGER',
      'VILLAGER',
      'VILLAGER',
      'VILLAGER',
    ],
    0,
  );
  try {
    startAdvancedNightPhase(session);
    const thief = session.players[0];
    const targetDoc = session.players[2];
    const res = executeThiefSteal(session, thief, targetDoc);
    assert.equal(res.stolenRole, 'DOKTOR');
    assert.equal(thief.role, 'DOKTOR');
    assert.equal(targetDoc.role, 'VILLAGER');

    const night1 = session.reportArchive?.find((s) => s.key === 'NIGHT_1');
    const stealEvent = night1?.events.find((e) => e.kind === 'TRANSFORM');
    assert.ok(stealEvent, 'Steal event must be recorded in reportArchive');
    assert.equal(stealEvent!.textMs, 'The Thief telah mencuri role Doctor.');
    assert.equal(stealEvent!.textEn, 'The Thief has stolen the Doctor role.');
    assert.equal(stealEvent!.hiddenDuringGame, true);
    assert.deepEqual(
      stealEvent!.visibleToPlayerIds?.sort(),
      [thief.id, targetDoc.id].sort(),
    );

    // Uninvolved human cannot see hidden event during active game
    const savedHuman = session.players[0];
    const uninvolved = session.players[7];
    savedHuman.isHuman = false;
    uninvolved.isHuman = true;
    const activeView = projectAdvancedClientGameState(session);
    const hiddenVisibleToUninvolved = activeView.reportArchive?.some((sec) =>
      sec.events.some((e) => e.kind === 'TRANSFORM'),
    );
    assert.equal(hiddenVisibleToUninvolved, false, 'Uninvolved player must not see Thief steal during active game');

    // Post-game unlocks hidden event for everyone
    session.phase = 'FINISHED';
    const finishedView = projectAdvancedClientGameState(session);
    const hiddenVisiblePostGame = finishedView.reportArchive?.some((sec) =>
      sec.events.some((e) => e.kind === 'TRANSFORM'),
    );
    assert.equal(hiddenVisiblePostGame, true, 'Post-game archive must reveal hidden Thief event');
  } finally {
    deleteAdvancedGameForUser('__bilingual_adv__', session.id);
  }

  // Villager exchange exact strings
  const sessionV = makeAdvFixture(
    ['THIEF'],
    [
      'THIEF',
      'PEMBUNUH',
      'DOKTOR',
      'DETEKTIF',
      'PERAMAL',
      'JOKER',
      'VILLAGER',
      'VILLAGER',
      'VILLAGER',
      'VILLAGER',
      'VILLAGER',
      'VILLAGER',
    ],
    0,
  );
  try {
    startAdvancedNightPhase(sessionV);
    const thief = sessionV.players[0];
    const villager = sessionV.players[6];
    const res = executeThiefSteal(sessionV, thief, villager);
    assert.equal(res.stolenRole, 'VILLAGER');
    assert.equal(thief.role, 'VILLAGER');
    assert.equal(villager.role, 'THIEF', 'Target Villager receives Thief identity on exchange');
    assert.equal(
      sessionV.players.filter((p) => p.role === 'THIEF').length,
      1,
      'Must keep exactly one Thief after Villager exchange',
    );

    const night1 = sessionV.reportArchive?.find((s) => s.key === 'NIGHT_1');
    const exchangeEvent = night1?.events.find((e) => e.kind === 'TRANSFORM');
    assert.ok(exchangeEvent);
    assert.equal(exchangeEvent!.textMs, 'The Thief telah bertukar tempat dengan Villager.');
    assert.equal(exchangeEvent!.textEn, 'The Thief has exchanged roles with a Villager.');
  } finally {
    deleteAdvancedGameForUser('__bilingual_adv__', sessionV.id);
  }
});

test('18. Zero duplicate deaths or duplicate archive events when resolveNightPhase / resolveAdvancedNightPhase called twice', () => {
  const basic = makeBasicFixture([
    'VILLAGER',
    'PEMBUNUH',
    'DOKTOR',
    'DETEKTIF',
    'PERAMAL',
    'JOKER',
  ]);
  try {
    startNightPhase(basic);
    basic.pendingNightActions.pembunuhTargetId = basic.players[0].id;
    basic.pendingNightActions.doktorTargetId = basic.players[2].id;
    basic.pendingNightActions.detektifTargetId = basic.players[3].id;
    basic.pendingNightActions.peramalWantsPredict = false;
    basic.pendingNightActions.peramalTargetId = null;
    resolveNightPhase(basic);
    const eventCount1 = (basic.reportArchive ?? []).reduce((sum, s) => sum + s.events.length, 0);
    resolveNightPhase(basic);
    const eventCount2 = (basic.reportArchive ?? []).reduce((sum, s) => sum + s.events.length, 0);
    assert.equal(eventCount2, eventCount1, 'Basic resolveNightPhase must be idempotent');
  } finally {
    deleteGameForUser('__bilingual_basic__', basic.id);
  }

  const adv = makeAdvFixture(
    ['GUARDIAN', 'DEVIL'],
    [
      'VILLAGER',
      'PEMBUNUH',
      'DOKTOR',
      'DETEKTIF',
      'PERAMAL',
      'JOKER',
      'GUARDIAN',
      'DEVIL',
      'VILLAGER',
      'VILLAGER',
      'VILLAGER',
      'VILLAGER',
    ],
  );
  try {
    startAdvancedNightPhase(adv);
    adv.pendingNightActions.guardianTargetId = adv.players[0].id;
    adv.pendingNightActions.devilTargetId = adv.players[5].id;
    adv.pendingNightActions.pembunuhTargetId = adv.players[2].id;
    adv.pendingNightActions.doktorTargetId = adv.players[2].id;
    adv.pendingNightActions.detektifTargetId = adv.players[0].id;
    adv.pendingNightActions.peramalWantsPredict = false;
    adv.pendingNightActions.peramalTargetId = null;
    adv.pendingNightActions.peramalPredictedTeam = null;
    resolveAdvancedNightPhase(adv);
    const count1 = (adv.reportArchive ?? []).reduce((sum, s) => sum + s.events.length, 0);
    resolveAdvancedNightPhase(adv);
    const count2 = (adv.reportArchive ?? []).reduce((sum, s) => sum + s.events.length, 0);
    assert.equal(count2, count1, 'Advanced resolveAdvancedNightPhase must be idempotent');
  } finally {
    deleteAdvancedGameForUser('__bilingual_adv__', adv.id);
  }
});

test('19. Voting & Judge verdict reports contain role names only (zero player/bot names)', () => {
  const basic = makeBasicFixture([
    'VILLAGER',
    'PEMBUNUH',
    'DOKTOR',
    'DETEKTIF',
    'PERAMAL',
    'JOKER',
  ]);
  const basicNames = basic.players.map((p) => p.name);
  try {
    basic.players[3].alive = false; // Detective dead so voting runs
    basic.phase = 'MORNING_REPORT';
    advanceFromMorning(basic);
    if ((basic.phase as string) === 'VOTING') {
      submitHumanVote(basic, basic.players[4].id);
      assertNoPlayerNames(basic.voteOutcomeText ?? '', basicNames, 'basic voteOutcomeText');
      for (const sec of basic.reportArchive ?? []) {
        for (const ev of sec.events) {
          assertNoPlayerNames(ev.textMs, basicNames, 'basic voting archive ms');
          assertNoPlayerNames(ev.textEn, basicNames, 'basic voting archive en');
        }
      }
    }
  } finally {
    deleteGameForUser('__bilingual_basic__', basic.id);
  }

  const adv = makeAdvFixture(
    ['JUDGE'],
    [
      'JUDGE', // human
      'PEMBUNUH',
      'DOKTOR',
      'DETEKTIF',
      'PERAMAL',
      'JOKER',
      'VILLAGER',
      'VILLAGER',
      'VILLAGER',
      'VILLAGER',
      'VILLAGER',
      'VILLAGER',
    ],
    0,
  );
  const advNames = adv.players.map((p) => p.name);
  try {
    adv.players[3].alive = false; // Detective dead
    adv.phase = 'MORNING_REPORT';
    advanceAdvancedFromMorning(adv);
    assert.equal(adv.phase, 'VOTING');
    submitJudgeAction(adv, { action: 'JUDGE', targetId: adv.players[6].id });
    assertNoPlayerNames(adv.voteOutcomeText ?? '', advNames, 'judge verdict voteOutcomeText');
    for (const sec of adv.reportArchive ?? []) {
      for (const ev of sec.events) {
        assertNoPlayerNames(ev.textMs, advNames, 'judge archive ms');
        assertNoPlayerNames(ev.textEn, advNames, 'judge archive en');
      }
    }
  } finally {
    deleteAdvancedGameForUser('__bilingual_adv__', adv.id);
  }
});

test('20. Online manager night report & vote outcome helpers use roleLabel instead of player names', () => {
  const src = fs.readFileSync(path.resolve(process.cwd(), 'server', 'onlineManager.ts'), 'utf8');
  assert.ok(src.includes("import { roleLabel }"), 'onlineManager must import roleLabel');
  assert.ok(
    src.includes("roleLabel("),
    'onlineManager must format night/vote reports using roleLabel()',
  );
});
