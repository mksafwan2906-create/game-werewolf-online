import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceAdvancedNightTurnStep,
  assignAdvancedRolesUniformly,
  buildAdvancedRolePool,
  createAdvancedGameSession,
  deleteAdvancedGameForUser,
  evaluateAdvancedWinCondition,
  projectAdvancedClientGameState,
  resolveAdvancedNightPhase,
  startAdvancedNightPhase,
  submitAdvancedHumanNightAction,
  type AdvancedGameSession,
} from './advancedGameEngine.ts';
import { createGameSession, deleteGameForUser } from './gameEngine.ts';
import {
  ALL_ADVANCED_ROLES,
  ADVANCED_ROLES_INFO,
  type AdvancedRoleId,
  type AnyRoleId,
} from '../src/shared/types.ts';

function makeAdvFixture(
  selectedAdv: AdvancedRoleId[],
  roles: AnyRoleId[],
  humanIndex = 0,
): AdvancedGameSession {
  const totalPlayers = roles.length;
  const session = createAdvancedGameSession(
    '__envious_test__',
    'TestHuman',
    totalPlayers,
    'NORMAL',
    selectedAdv,
  );
  for (let i = 0; i < totalPlayers; i += 1) {
    const p = session.players[i];
    const role = roles[i];
    p.isHuman = i === humanIndex;
    p.name = p.isHuman ? 'TestHuman' : `Bot_${i}`;
    p.role = role;
    p.originalRole = role;
    p.team =
      role === 'PEMBUNUH' || role === 'DEVIL' || role === 'ENVIOUS'
        ? 'EVIL'
        : role === 'JOKER' || role === 'COPIER' || role === 'THIEF'
        ? 'NEUTRAL'
        : 'GOOD';
    p.alive = true;
    p.enviousState = role === 'ENVIOUS' ? 'ENVIOUS' : null;
    p.enviousNightsSpent = 0;
    p.enviousLovedPlayerId = null;
    p.enviousBanner = null;
  }
  return session;
}

test('1-3. Envious is selectable in Advanced setup, included iff selected, and assignable to human or bot without duplicates', () => {
  assert.ok(ALL_ADVANCED_ROLES.includes('ENVIOUS'), 'ENVIOUS must be in ALL_ADVANCED_ROLES');
  assert.equal(ADVANCED_ROLES_INFO.ENVIOUS.nightOrderLabel, 'Langkah 8 (Selepas Seer)');

  const withEnvious = buildAdvancedRolePool(12, ['ENVIOUS']);
  assert.equal(withEnvious.filter((r) => r === 'ENVIOUS').length, 1, 'Exactly one Envious when selected');

  const withoutEnvious = buildAdvancedRolePool(12, ['GUARDIAN']);
  assert.equal(withoutEnvious.filter((r) => r === 'ENVIOUS').length, 0, 'Zero Envious when not selected');

  let sawHuman = false;
  let sawBot = false;
  for (let i = 0; i < 300; i += 1) {
    const { humanRole, botRoles } = assignAdvancedRolesUniformly(12, ['ENVIOUS']);
    const total = [humanRole, ...botRoles].filter((r) => r === 'ENVIOUS').length;
    assert.equal(total, 1, 'Never duplicate Envious');
    if (humanRole === 'ENVIOUS') sawHuman = true;
    if (botRoles.includes('ENVIOUS')) sawBot = true;
    if (sawHuman && sawBot) break;
  }
  assert.ok(sawHuman, 'Envious must be assignable to human');
  assert.ok(sawBot, 'Envious must be assignable to bots');
});

test('4-7. Exact 9-step night order puts The Envious at step 8 (after Seer, before Copier) and blocks early selection', () => {
  const session = makeAdvFixture(
    ['THIEF', 'GUARDIAN', 'DEVIL', 'COPIER', 'JUDGE', 'ENVIOUS'],
    [
      'ENVIOUS', // human (index 0)
      'THIEF',
      'GUARDIAN',
      'DEVIL',
      'PEMBUNUH',
      'DOKTOR',
      'DETEKTIF',
      'PERAMAL',
      'COPIER',
      'JUDGE',
      'JOKER',
      'VILLAGER',
    ],
    0,
  );
  try {
    startAdvancedNightPhase(session);
    assert.deepEqual(
      session.activeNightSequence,
      ['THIEF', 'GUARDIAN', 'DEVIL', 'PEMBUNUH', 'DOKTOR', 'DETEKTIF', 'PERAMAL', 'ENVIOUS', 'COPIER'],
      'Night 1 sequence must be Thief, Guardian, Devil, Killer, Doctor, Detective, Seer, The Envious, Copier',
    );

    const envious = session.players[0];
    assert.equal(envious.enviousState, 'ENVIOUS');
    assert.equal(envious.team, 'EVIL');
    assert.equal(envious.enviousNightsSpent, 0);

    // Move directly to ENVIOUS step on Night 1 and ensure human cannot select before 3 nights
    session.nightStepIndex = session.activeNightSequence.indexOf('ENVIOUS');
    session.nightTurnStatuses.ENVIOUS = 'IN_PROGRESS';
    const earlyAttempt = submitAdvancedHumanNightAction(session, { targetId: session.players[11].id });
    assert.equal(earlyAttempt.ok, false, 'Must reject Envious selection before 3 completed nights');

    // View must not show selection prompt on Night 1
    const view1 = projectAdvancedClientGameState(session);
    assert.equal(view1.nightPrompt, null, 'No selection prompt during first 3 nights');
    assert.equal(view1.advancedStatus?.enviousState, 'ENVIOUS');
    assert.equal(view1.advancedStatus?.enviousNightsSpent, 0);

    // Resolve Nights 1, 2, 3 and verify exact single-increment per night + archive report
    for (let n = 1; n <= 3; n += 1) {
      if (n > 1) {
        session.phase = 'MORNING_REPORT';
        startAdvancedNightPhase(session);
        assert.equal(
          session.activeNightSequence.indexOf('ENVIOUS'),
          session.activeNightSequence.indexOf('PERAMAL') + 1,
          `Night ${n} must keep ENVIOUS immediately after PERAMAL`,
        );
      }
      resolveAdvancedNightPhase(session);
      // Calling resolve a second time must NOT double-increment!
      resolveAdvancedNightPhase(session);
      assert.equal(envious.enviousNightsSpent, n, `Night ${n} counter must be exactly ${n}/3`);
    }

    const night1Events = session.reportArchive.find((s) => s.key === 'NIGHT_1')?.events ?? [];
    const waitEvent = night1Events.find((e) => e.kind === 'ENVIOUS');
    assert.ok(waitEvent, 'Night 1 must record Envious wait report');
    assert.equal(waitEvent!.textMs, 'The Envious masih berada dalam Envious State.');
    assert.equal(waitEvent!.textEn, 'The Envious remains in Envious State.');
  } finally {
    deleteAdvancedGameForUser('__envious_test__', session.id);
  }
});

test('8-14. Human Envious full cycle: choose after 3 nights -> LOVING (Good) -> loved dies -> reset 0/3 -> repeat cycle', () => {
  const session = makeAdvFixture(
    ['ENVIOUS', 'DEVIL', 'GUARDIAN'],
    [
      'ENVIOUS', // human
      'PEMBUNUH',
      'DOKTOR',
      'DETEKTIF',
      'PERAMAL',
      'JOKER',
      'DEVIL',
      'GUARDIAN',
      'VILLAGER',
      'VILLAGER',
      'VILLAGER',
      'VILLAGER',
    ],
    0,
  );
  try {
    const envious = session.players[0];
    const loved1 = session.players[8];
    const loved2 = session.players[9];

    // Complete 3 nights
    for (let n = 1; n <= 3; n += 1) {
      startAdvancedNightPhase(session);
      resolveAdvancedNightPhase(session);
      if (session.phase === 'MORNING_REPORT') session.phase = 'MORNING_REPORT';
    }
    assert.equal(envious.enviousNightsSpent, 3);

    // Night 4: Human receives YOUR TIME HAS COME! prompt at ENVIOUS step
    startAdvancedNightPhase(session);
    session.nightStepIndex = session.activeNightSequence.indexOf('ENVIOUS');
    session.nightTurnStatuses.ENVIOUS = 'IN_PROGRESS';
    const promptView = projectAdvancedClientGameState(session);
    assert.ok(promptView.nightPrompt, 'Night 4 must prompt human Envious');
    assert.equal(promptView.nightPrompt?.role, 'ENVIOUS');
    assert.ok(
      promptView.nightPrompt?.validTargets.every((t) => t.id !== envious.id),
      'Envious cannot target self',
    );

    const selfReject = submitAdvancedHumanNightAction(session, { targetId: envious.id });
    assert.equal(selfReject.ok, false, 'Envious selecting self must fail');

    const pickOk = submitAdvancedHumanNightAction(session, { targetId: loved1.id });
    assert.equal(pickOk.ok, true, 'Envious choosing living player on Night 4 must succeed');
    assert.equal(envious.enviousState, 'LOVING');
    assert.equal(envious.team, 'GOOD');
    assert.equal(envious.enviousLovedPlayerId, loved1.id);
    assert.equal(envious.enviousBanner, 'ENTERED_LOVING');
    assert.equal(loved1.role, 'VILLAGER', 'Loved player keeps own role');
    assert.equal(loved1.team, 'GOOD', 'Loved player keeps own team');

    const night4Events = session.reportArchive.find((s) => s.key === 'NIGHT_4')?.events ?? [];
    const loveEvent = night4Events.find((e) => e.kind === 'ENVIOUS');
    assert.ok(loveEvent);
    assert.equal(loveEvent!.textMs, 'The Envious telah memasuki Loving State.');
    assert.equal(loveEvent!.textEn, 'The Envious has entered Loving State.');

    // Night 5: Killer kills loved1 -> Envious immediately resets to ENVIOUS (Evil) & 0/3
    session.phase = 'MORNING_REPORT';
    startAdvancedNightPhase(session);
    session.pendingNightActions.pembunuhTargetId = loved1.id;
    resolveAdvancedNightPhase(session);

    assert.equal(loved1.alive, false);
    assert.equal(envious.enviousState, 'ENVIOUS');
    assert.equal(envious.team, 'EVIL');
    assert.equal(envious.enviousLovedPlayerId, null);
    assert.equal(envious.enviousNightsSpent, 0);
    assert.equal(envious.enviousBanner, 'LOST_LOVE');

    const night5Events = session.reportArchive.find((s) => s.key === 'NIGHT_5')?.events ?? [];
    const resetEvent = night5Events.find((e) => e.kind === 'ENVIOUS');
    assert.ok(resetEvent);
    assert.equal(resetEvent!.textMs, 'The Envious telah kembali ke Envious State.');
    assert.equal(resetEvent!.textEn, 'The Envious has returned to Envious State.');

    // Repeat cycle: Nights 6, 7, 8 -> 1/3, 2/3, 3/3
    for (let k = 1; k <= 3; k += 1) {
      session.phase = 'MORNING_REPORT';
      startAdvancedNightPhase(session);
      resolveAdvancedNightPhase(session);
      assert.equal(envious.enviousNightsSpent, k, `Second cycle night ${k} must reach ${k}/3`);
    }

    // Night 9: Pick second living player loved2 -> LOVING (Good) again!
    session.phase = 'MORNING_REPORT';
    startAdvancedNightPhase(session);
    session.nightStepIndex = session.activeNightSequence.indexOf('ENVIOUS');
    session.nightTurnStatuses.ENVIOUS = 'IN_PROGRESS';
    const pick2 = submitAdvancedHumanNightAction(session, { targetId: loved2.id });
    assert.equal(pick2.ok, true);
    assert.equal(envious.enviousState, 'LOVING');
    assert.equal(envious.team, 'GOOD');
    assert.equal(envious.enviousLovedPlayerId, loved2.id);
    assert.equal(envious.enviousBanner, 'ENTERED_LOVING');
  } finally {
    deleteAdvancedGameForUser('__envious_test__', session.id);
  }
});

test('15. Bot-controlled Envious tracks nights, selects living player after 3 nights, and resets on death', () => {
  const session = makeAdvFixture(
    ['ENVIOUS'],
    [
      'VILLAGER', // human
      'ENVIOUS', // bot (index 1)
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
    ],
    0,
  );
  try {
    const botEnvious = session.players[1];

    // Nights 1-3: advance step-by-step on ENVIOUS; bot must NOT select early
    for (let n = 1; n <= 3; n += 1) {
      session.phase = n === 1 ? 'ROLE_REVEAL' : 'MORNING_REPORT';
      startAdvancedNightPhase(session);
      session.nightStepIndex = session.activeNightSequence.indexOf('ENVIOUS');
      session.nightTurnStatuses.ENVIOUS = 'IN_PROGRESS';
      // Mark as WAITING so bot action handler runs
      session.nightTurnStatuses.ENVIOUS = 'WAITING';
      advanceAdvancedNightTurnStep(session);
      assert.equal(botEnvious.enviousState, 'ENVIOUS', `Bot must stay ENVIOUS on Night ${n}`);
      assert.equal(botEnvious.enviousNightsSpent, n, `Bot counter must be ${n} on Night ${n}`);
    }

    // Night 4: bot selects an eligible living player automatically!
    session.phase = 'MORNING_REPORT';
    startAdvancedNightPhase(session);
    session.nightStepIndex = session.activeNightSequence.indexOf('ENVIOUS');
    session.nightTurnStatuses.ENVIOUS = 'WAITING';
    advanceAdvancedNightTurnStep(session);
    assert.equal(botEnvious.enviousState, 'LOVING', 'Bot Envious must enter Loving State on Night 4');
    assert.equal(botEnvious.team, 'GOOD');
    assert.ok(botEnvious.enviousLovedPlayerId && botEnvious.enviousLovedPlayerId !== botEnvious.id);

    // Kill bot's loved player -> bot resets immediately to ENVIOUS (Evil) & 0/3
    session.phase = 'MORNING_REPORT';
    startAdvancedNightPhase(session);
    session.pendingNightActions.pembunuhTargetId = botEnvious.enviousLovedPlayerId;
    resolveAdvancedNightPhase(session);
    assert.equal(botEnvious.enviousState, 'ENVIOUS');
    assert.equal(botEnvious.team, 'EVIL');
    assert.equal(botEnvious.enviousLovedPlayerId, null);
    assert.equal(botEnvious.enviousNightsSpent, 0);
  } finally {
    deleteAdvancedGameForUser('__envious_test__', session.id);
  }
});

test('16-19. Final team reflects current Envious state; Basic Mode remains completely untouched', () => {
  const sEvil = makeAdvFixture(
    ['ENVIOUS'],
    ['ENVIOUS', 'PEMBUNUH', 'DOKTOR', 'DETEKTIF', 'PERAMAL', 'VILLAGER', 'JOKER', 'VILLAGER', 'VILLAGER', 'VILLAGER', 'VILLAGER', 'VILLAGER'],
    0,
  );
  try {
    // Only Killer dead, Envious still alive in ENVIOUS (Evil) -> Good CANNOT win yet!
    for (const p of sEvil.players) p.alive = false;
    sEvil.players[0].alive = true; // Envious (ENVIOUS = Evil)
    sEvil.players[2].alive = true; // Doctor
    sEvil.players[3].alive = true; // Detective
    sEvil.players[4].alive = true; // Seer
    assert.equal(evaluateAdvancedWinCondition(sEvil), null, 'Good cannot win while ENVIOUS Envious is alive');

    // Switch same Envious to LOVING (Good) -> Good WINS immediately (zero living Evil, no Copier)!
    sEvil.players[0].enviousState = 'LOVING';
    sEvil.players[0].team = 'GOOD';
    sEvil.players[0].enviousLovedPlayerId = sEvil.players[2].id;
    assert.equal(evaluateAdvancedWinCondition(sEvil)?.winner, 'GOOD');
  } finally {
    deleteAdvancedGameForUser('__envious_test__', sEvil.id);
  }

  // Basic Mode sanity check (no Envious anywhere)
  const basic = createGameSession('__envious_test__', 'BasicHuman', 6, 'NORMAL');
  try {
    assert.equal(basic.players.filter((p) => (p.role as string) === 'ENVIOUS').length, 0);
    assert.equal(basic.totalPlayers, 6);
  } finally {
    deleteGameForUser('__envious_test__', basic.id);
  }
});
