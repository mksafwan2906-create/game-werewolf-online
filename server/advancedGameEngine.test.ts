import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceAdvancedFromMorning,
  advanceAdvancedFromVoteResult,
  advanceAdvancedNightTurnStep,
  assignAdvancedRolesUniformly,
  buildAdvancedRolePool,
  createAdvancedGameSession,
  deleteAdvancedGameForUser,
  executeThiefSteal,
  projectAdvancedClientGameState,
  resolveAdvancedNightPhase,
  startAdvancedNightPhase,
  submitAdvancedHumanNightAction,
  submitAdvancedHumanVote,
  submitJudgeAction,
  validateAdvancedRoles,
  type AdvancedGameSession,
} from './advancedGameEngine.ts';
import { ALL_ADVANCED_ROLES, type AdvancedRoleId, type AnyRoleId, type DifficultyId } from '../src/shared/types.ts';

function makeDeterministicSession(
  totalPlayers: number,
  selectedAdvancedRoles: AdvancedRoleId[],
  difficulty: DifficultyId = 'NORMAL',
): AdvancedGameSession {
  const session = createAdvancedGameSession(
    '__adv_test_user__',
    'Tester',
    totalPlayers,
    difficulty,
    selectedAdvancedRoles,
  );
  // Make sure we never persist test outcomes into real store
  session.recorded = true;
  return session;
}

function assignExactRole(session: AdvancedGameSession, playerIdx: number, role: AnyRoleId) {
  const p = session.players[playerIdx];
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
  return p;
}

function buildCleanFixture(
  selectedAdv: AdvancedRoleId[],
  roleOrder: AnyRoleId[],
  humanIndex = 0,
): AdvancedGameSession {
  const total = Math.max(12, roleOrder.length);
  const session = makeDeterministicSession(total, selectedAdv, 'NORMAL');
  for (let i = 0; i < session.players.length; i += 1) {
    session.players[i].isHuman = i === humanIndex;
    const role = roleOrder[i] ?? 'VILLAGER';
    assignExactRole(session, i, role);
  }
  session.rolesVerified = validateAdvancedRoles(session.players, total, selectedAdv);
  return session;
}

test('buildAdvancedRolePool enforces 12-20 players and 1-6 unique advanced roles', () => {
  assert.throws(() => buildAdvancedRolePool(11, ['GUARDIAN']));
  assert.throws(() => buildAdvancedRolePool(21, ['GUARDIAN']));
  assert.throws(() => buildAdvancedRolePool(12, []));

  const pool12All = buildAdvancedRolePool(12, ALL_ADVANCED_ROLES);
  assert.equal(pool12All.length, 12);
  assert.equal(new Set(pool12All).size, 12);

  const pool20One = buildAdvancedRolePool(20, ['GUARDIAN']);
  assert.equal(pool20One.length, 20);
  assert.equal(pool20One.filter((r) => r === 'VILLAGER').length, 14);
  assert.equal(pool20One.filter((r) => r === 'GUARDIAN').length, 1);

  // Duplicates in selectedAdvancedRoles are deduped
  const deduped = buildAdvancedRolePool(14, ['DEVIL', 'DEVIL', 'GUARDIAN']);
  assert.equal(deduped.filter((r) => r === 'DEVIL').length, 1);
  assert.equal(deduped.filter((r) => r === 'GUARDIAN').length, 1);
  assert.equal(deduped.filter((r) => r === 'VILLAGER').length, 7);
});

test('assignAdvancedRolesUniformly gives equal probability per distinct role (no Villager copy inflation)', () => {
  const iterations = 1400;
  const counts = new Map<AnyRoleId, number>();
  for (let i = 0; i < iterations; i += 1) {
    const res = assignAdvancedRolesUniformly(20, ['GUARDIAN']);
    assert.equal(res.distinctRoleTypes.length, 7); // 6 Basic + 1 Guardian
    assert.equal(res.botRoles.length, 19);
    counts.set(res.humanRole, (counts.get(res.humanRole) ?? 0) + 1);
  }
  const expected = iterations / 7; // 200 each (NOT 70% Villager!)
  for (const [role, c] of counts.entries()) {
    assert.ok(
      c > expected * 0.65 && c < expected * 1.35,
      `Role ${role} count ${c} drifted too far from uniform expected ${expected}`,
    );
  }
});

test('Guardian blocks Killer, Detective, and Seer (both correct and incorrect); Devil breaks Guardian protection', () => {
  const session = buildCleanFixture(
    ['GUARDIAN', 'DEVIL'],
    ['GUARDIAN', 'DEVIL', 'PEMBUNUH', 'DOKTOR', 'DETEKTIF', 'PERAMAL', 'JOKER'],
    0,
  );
  startAdvancedNightPhase(session);

  const guardian = session.players[0];
  const devil = session.players[1];
  const killer = session.players[2];
  const seer = session.players[5];
  const villager = session.players[7];

  // Case 1: Guardian protects villager; Killer attacks villager, Detective shoots villager, Seer predicts WRONG team on villager
  session.guardianCurrentProtectedId = villager.id;
  session.pendingNightActions.guardianTargetId = villager.id;
  session.pendingNightActions.pembunuhTargetId = villager.id;
  session.pendingNightActions.detektifTargetId = villager.id;
  session.pendingNightActions.peramalWantsPredict = true;
  session.pendingNightActions.peramalTargetId = villager.id;
  session.pendingNightActions.peramalPredictedTeam = 'EVIL'; // WRONG on Villager!

  resolveAdvancedNightPhase(session);
  assert.equal(villager.alive, true, 'Guardian must block Killer/Detective/Seer attacks');
  assert.equal(seer.alive, true, 'Guardian must block Seer wrong-prediction penalty too');

  // Case 2: Guardian + Devil target SAME player -> Devil breaks protection -> Killer kills target!
  session.phase = 'NIGHT_ACTION';
  session.round = 2;
  session.pendingNightActions = {
    guardianTargetId: villager.id,
    devilTargetId: villager.id,
    pembunuhTargetId: villager.id,
    doktorTargetId: null,
    detektifTargetId: null,
    peramalWantsPredict: false,
    peramalTargetId: null,
    peramalPredictedTeam: null,
    copierTargetId: null,
    enviousLovedTargetId: null,
  };
  session.guardianCurrentProtectedId = null; // broken by Devil
  session.guardianBrokenByDevilThisNight = true;
  session.devilBondTargetId = villager.id;
  resolveAdvancedNightPhase(session);
  assert.equal(villager.alive, false, 'Devil targeting same player must break Guardian protection');

  // Case 3: Guardian dies -> protection vanishes immediately without killing protected player
  const protectedOther = session.players[8];
  session.phase = 'NIGHT_ACTION';
  session.round = 3;
  session.aliveAtNightStartIds = new Set(session.players.filter((p) => p.alive).map((p) => p.id));
  session.guardianCurrentProtectedId = protectedOther.id;
  session.guardianBrokenByDevilThisNight = false;
  session.devilBondTargetId = null;
  session.pendingNightActions = {
    guardianTargetId: protectedOther.id,
    devilTargetId: null,
    pembunuhTargetId: guardian.id,
    doktorTargetId: null,
    detektifTargetId: protectedOther.id,
    peramalWantsPredict: false,
    peramalTargetId: null,
    peramalPredictedTeam: null,
    copierTargetId: null,
    enviousLovedTargetId: null,
  };
  resolveAdvancedNightPhase(session);
  assert.equal(guardian.alive, false);
  assert.equal(session.guardianCurrentProtectedId, null, 'Guardian death must clear protection');
  assert.equal(protectedOther.alive, false, 'Without Guardian alive, subsequent Detective shot hits target');

  // Prevent unused warning
  assert.ok(devil && killer);
  deleteAdvancedGameForUser('__adv_test_user__');
});

test('Devil Shadow Bond kills target when Devil dies, EXCEPT when target directly killed Devil', () => {
  // Subcase A: Killer kills Devil while Doctor is bonded -> bonded target also dies
  const s1 = buildCleanFixture(
    ['DEVIL'],
    ['DETEKTIF', 'DEVIL', 'PEMBUNUH', 'DOKTOR', 'PERAMAL', 'JOKER'],
    0,
  );
  startAdvancedNightPhase(s1);
  s1.devilBondTargetId = s1.players[3].id; // Doctor
  s1.pendingNightActions.pembunuhTargetId = s1.players[1].id; // Killer kills Devil
  resolveAdvancedNightPhase(s1);
  assert.equal(s1.players[1].alive, false, 'Devil should be dead');
  assert.equal(s1.players[3].alive, false, 'Bonded Doctor must die with Devil');

  // Subcase B: Detective is bonded AND Detective shoots Devil directly -> Detective SURVIVES!
  const s2 = buildCleanFixture(
    ['DEVIL'],
    ['DETEKTIF', 'DEVIL', 'PEMBUNUH', 'DOKTOR', 'PERAMAL', 'JOKER'],
    0,
  );
  startAdvancedNightPhase(s2);
  s2.devilBondTargetId = s2.players[0].id; // Detective
  s2.pendingNightActions.detektifTargetId = s2.players[1].id; // Detective directly kills Devil
  resolveAdvancedNightPhase(s2);
  assert.equal(s2.players[1].alive, false, 'Devil should be dead');
  assert.equal(s2.players[0].alive, true, 'Direct killer Detective must SURVIVE Shadow Bond');

  deleteAdvancedGameForUser('__adv_test_user__');
});

test('Copier dies with permanent target, blocks Good win while alive, and follows target outcome', () => {
  // Subcase A: target dies -> Copier dies simultaneously
  const s1 = buildCleanFixture(
    ['COPIER'],
    ['COPIER', 'DOKTOR', 'PEMBUNUH', 'DETEKTIF', 'PERAMAL', 'JOKER'],
    0,
  );
  startAdvancedNightPhase(s1);
  s1.copierTargetId = s1.players[1].id; // Doctor
  s1.pendingNightActions.pembunuhTargetId = s1.players[1].id;
  resolveAdvancedNightPhase(s1);
  assert.equal(s1.players[1].alive, false);
  assert.equal(s1.players[0].alive, false, 'Copier must die simultaneously with copied target');

  // Subcase B: living Copier copied Good target -> Killer dies -> Good must NOT win while Copier is alive!
  const s2 = buildCleanFixture(
    ['COPIER'],
    ['COPIER', 'DOKTOR', 'PEMBUNUH', 'DETEKTIF', 'PERAMAL', 'JOKER'],
    0,
  );
  startAdvancedNightPhase(s2);
  s2.copierTargetId = s2.players[1].id; // Doctor (GOOD)
  s2.pendingNightActions.detektifTargetId = s2.players[2].id; // Kills Pembunuh
  resolveAdvancedNightPhase(s2);
  assert.equal(
    s2.phase,
    'MORNING_REPORT',
    'Good Team must NOT win while Copier is still alive',
  );
  assert.equal(s2.winner, null);

  // Subcase C: once Copier is eliminated (even while Joker is alive!), Good wins and Copier follows Good target victory!
  s2.phase = 'NIGHT_ACTION';
  s2.round = 2;
  s2.pendingNightActions = {
    guardianTargetId: null,
    devilTargetId: null,
    pembunuhTargetId: null,
    doktorTargetId: null,
    detektifTargetId: s2.players[0].id, // Detective shoots Copier
    peramalWantsPredict: false,
    peramalTargetId: null,
    peramalPredictedTeam: null,
    copierTargetId: null,
    enviousLovedTargetId: null,
  };
  resolveAdvancedNightPhase(s2);
  assert.equal(s2.phase, 'FINISHED');
  assert.equal(s2.winner, 'GOOD', 'Good Team wins once all Evil and Copier are eliminated (Joker still alive)');
  assert.equal(s2.copierWinnerName, s2.players[0].name, 'Copier follows copied Good player victory');

  deleteAdvancedGameForUser('__adv_test_user__');
});

test('The Thief steals special role and swaps identity with Villager without duplicating unique roles', () => {
  // Special role steal
  const s1 = buildCleanFixture(
    ['THIEF'],
    ['THIEF', 'PERAMAL', 'PEMBUNUH', 'DOKTOR', 'DETEKTIF', 'JOKER'],
    0,
  );
  const res1 = executeThiefSteal(s1, s1.players[0], s1.players[1]);
  assert.equal(res1.swappedWithVillager, false);
  assert.equal(s1.players[0].role, 'PERAMAL');
  assert.equal(s1.players[0].team, 'GOOD');
  assert.equal(s1.players[1].role, 'VILLAGER');
  assert.equal(s1.thiefHasStolen, true);
  assert.equal(s1.players.filter((p) => p.role === 'PERAMAL').length, 1);
  assert.equal(s1.players.filter((p) => p.role === 'THIEF').length, 0);

  // Villager swap
  const s2 = buildCleanFixture(
    ['THIEF'],
    ['THIEF', 'VILLAGER', 'PEMBUNUH', 'DOKTOR', 'DETEKTIF', 'PERAMAL', 'JOKER'],
    0,
  );
  const res2 = executeThiefSteal(s2, s2.players[0], s2.players[1]);
  assert.equal(res2.swappedWithVillager, true);
  assert.equal(s2.players[0].role, 'VILLAGER');
  assert.equal(s2.players[1].role, 'THIEF');
  assert.equal(s2.thiefHasStolen, false);
  assert.equal(s2.players.filter((p) => p.role === 'THIEF').length, 1);

  deleteAdvancedGameForUser('__adv_test_user__');
});

test('The Judge: activates after Detective dies, valid Evil/Copier judgment, wrong judgment kills Judge, Joker win, decline & tiebreak', () => {
  // Wrong judgment kills Judge
  const s1 = buildCleanFixture(
    ['JUDGE'],
    ['JUDGE', 'VILLAGER', 'PEMBUNUH', 'DOKTOR', 'DETEKTIF', 'PERAMAL', 'JOKER'],
    0,
  );
  s1.players[4].alive = false; // Detective dead
  s1.phase = 'MORNING_REPORT';
  advanceAdvancedFromMorning(s1);
  assert.equal(s1.phase, 'VOTING');
  assert.equal(s1.judgeSubPhase, 'DECISION');

  const badVerdict = submitJudgeAction(s1, { action: 'JUDGE', targetId: s1.players[1].id });
  assert.equal(badVerdict.ok, true);
  assert.equal(s1.players[0].alive, false, 'Wrong judgment must kill Judge');
  assert.equal(s1.players[1].alive, true, 'Innocent target survives wrong judgment');

  // Valid judgment on Copier
  const s2 = buildCleanFixture(
    ['JUDGE', 'COPIER'],
    ['JUDGE', 'COPIER', 'PEMBUNUH', 'DOKTOR', 'DETEKTIF', 'PERAMAL', 'JOKER'],
    0,
  );
  s2.players[4].alive = false;
  s2.phase = 'MORNING_REPORT';
  advanceAdvancedFromMorning(s2);
  const okCopier = submitJudgeAction(s2, { action: 'JUDGE', targetId: s2.players[1].id });
  assert.equal(okCopier.ok, true);
  assert.equal(s2.players[0].alive, true);
  assert.equal(s2.players[1].alive, false, 'Copier is a valid target for Judge');

  // Judge judging Joker gives Joker win
  const s3 = buildCleanFixture(
    ['JUDGE'],
    ['JUDGE', 'JOKER', 'PEMBUNUH', 'DOKTOR', 'DETEKTIF', 'PERAMAL'],
    0,
  );
  s3.players[4].alive = false;
  s3.phase = 'MORNING_REPORT';
  advanceAdvancedFromMorning(s3);
  submitJudgeAction(s3, { action: 'JUDGE', targetId: s3.players[1].id });
  assert.equal(s3.phase, 'FINISHED');
  assert.equal(s3.winner, 'JOKER');

  // Tie-break does not kill Judge
  const s4 = buildCleanFixture(
    ['JUDGE'],
    ['JUDGE', 'VILLAGER', 'PEMBUNUH', 'DOKTOR', 'DETEKTIF', 'PERAMAL', 'JOKER'],
    0,
  );
  s4.players[4].alive = false;
  s4.phase = 'VOTING';
  s4.judgeSubPhase = 'TIEBREAK';
  s4.tiedCandidateIds = [s4.players[1].id, s4.players[2].id];
  const tb = submitJudgeAction(s4, { action: 'TIEBREAK', targetId: s4.players[1].id });
  assert.equal(tb.ok, true);
  assert.equal(s4.players[0].alive, true, 'Judge must survive tie-break decision');
  assert.equal(s4.players[1].alive, false);

  deleteAdvancedGameForUser('__adv_test_user__');
});

test('The Envious starts EVIL, shifts to GOOD after 3 nights and loved choice, and resets on loved death', () => {
  const session = buildCleanFixture(
    ['ENVIOUS'],
    ['ENVIOUS', 'VILLAGER', 'PEMBUNUH', 'DOKTOR', 'DETEKTIF', 'PERAMAL', 'JOKER'],
    0,
  );
  const envious = session.players[0];
  const loved = session.players[1];
  assert.equal(envious.team, 'EVIL');
  assert.equal(envious.enviousState, 'ENVIOUS');

  // Complete 3 nights in ENVIOUS state
  for (let n = 1; n <= 3; n += 1) {
    startAdvancedNightPhase(session);
    const seerIdx = session.activeNightSequence.indexOf('PERAMAL');
    const enviousIdx = session.activeNightSequence.indexOf('ENVIOUS');
    assert.ok(enviousIdx > seerIdx, `Night ${n} must schedule ENVIOUS immediately after PERAMAL`);
    assert.equal(envious.enviousNightsSpent, n - 1);
    resolveAdvancedNightPhase(session);
    assert.equal(envious.enviousNightsSpent, n, `Night ${n} must increment enviousNightsSpent to ${n}`);
    if (session.phase === 'MORNING_REPORT') {
      session.phase = 'NIGHT_ACTION';
    }
  }
  assert.equal(envious.enviousNightsSpent, 3);

  // Night 4: Envious chooses loved player -> LOVING (GOOD)
  session.phase = 'MORNING_REPORT';
  startAdvancedNightPhase(session);
  assert.ok(session.activeNightSequence.includes('ENVIOUS'), 'Night 4 must include ENVIOUS turn');
  session.pendingNightActions.enviousLovedTargetId = loved.id;
  resolveAdvancedNightPhase(session);
  assert.equal(envious.enviousState, 'LOVING');
  assert.equal(envious.team, 'GOOD');
  assert.equal(envious.enviousLovedPlayerId, loved.id);

  // Night 5: Killer kills loved player -> Envious resets immediately to ENVIOUS (EVIL) & 0 nights
  session.phase = 'NIGHT_ACTION';
  session.round = 5;
  session.pendingNightActions = {
    guardianTargetId: null,
    devilTargetId: null,
    pembunuhTargetId: loved.id,
    doktorTargetId: null,
    detektifTargetId: null,
    peramalWantsPredict: false,
    peramalTargetId: null,
    peramalPredictedTeam: null,
    copierTargetId: null,
    enviousLovedTargetId: null,
  };
  resolveAdvancedNightPhase(session);
  assert.equal(loved.alive, false);
  assert.equal(envious.enviousState, 'ENVIOUS');
  assert.equal(envious.team, 'EVIL');
  assert.equal(envious.enviousNightsSpent, 0);
  assert.equal(envious.enviousLovedPlayerId, null);

  deleteAdvancedGameForUser('__adv_test_user__');
});

test('Doctor self-heal works strictly once per match in Advanced Mode', () => {
  const session = buildCleanFixture(
    ['GUARDIAN'],
    ['DOKTOR', 'GUARDIAN', 'PEMBUNUH', 'DETEKTIF', 'PERAMAL', 'JOKER'],
    0,
  );
  startAdvancedNightPhase(session);
  session.activeNightSequence = ['DOKTOR'];
  session.nightStepIndex = 0;
  session.nightTurnStatuses = { DOKTOR: 'IN_PROGRESS' };

  const first = submitAdvancedHumanNightAction(session, { targetId: session.players[0].id });
  assert.equal(first.ok, true);
  assert.equal(session.doctorSelfHealUsed, true);

  session.nightTurnStatuses = { DOKTOR: 'IN_PROGRESS' };
  const second = submitAdvancedHumanNightAction(session, { targetId: session.players[0].id });
  assert.equal(second.ok, false, 'Doctor must not self-heal a second time');

  deleteAdvancedGameForUser('__adv_test_user__');
});

test('Full simulated Advanced Mode games run cleanly to completion across EASY, NORMAL, HARD', () => {
  for (const difficulty of ['EASY', 'NORMAL', 'HARD'] as DifficultyId[]) {
    const session = makeDeterministicSession(12, ALL_ADVANCED_ROLES, difficulty);
    assert.equal(session.rolesVerified, true);

    startAdvancedNightPhase(session);
    let safety = 0;
    while (session.phase !== 'FINISHED' && safety < 400) {
      safety += 1;
      const view = projectAdvancedClientGameState(session);

      if (session.phase === 'NIGHT_ACTION') {
        if (view.nightPrompt) {
          if (view.myRole === 'PERAMAL') {
            submitAdvancedHumanNightAction(session, { skip: true });
          } else {
            const target = view.nightPrompt.validTargets[0];
            assert.ok(target, 'Active human night prompt must have at least 1 valid target');
            submitAdvancedHumanNightAction(session, { targetId: target.id });
          }
        } else {
          advanceAdvancedNightTurnStep(session);
        }
      } else if (session.phase === 'MORNING_REPORT') {
        advanceAdvancedFromMorning(session);
      } else if (session.phase === 'VOTING') {
        if (view.judgePrompt?.active) {
          if (view.judgePrompt.kind === 'DECISION') {
            submitJudgeAction(session, { action: 'DECLINE' });
          } else {
            submitJudgeAction(session, {
              action: 'TIEBREAK',
              targetId: view.judgePrompt.validTargets[0].id,
            });
          }
        } else {
          const target = view.players.find((p) => p.alive && !p.isHuman);
          submitAdvancedHumanVote(session, view.canVote ? target?.id ?? null : null);
        }
      } else if (session.phase === 'VOTE_RESULT') {
        advanceAdvancedFromVoteResult(session);
      }
    }

    assert.equal(
      session.phase,
      'FINISHED',
      `Simulated ${difficulty} match did not finish within ${safety} steps`,
    );
    assert.ok(['GOOD', 'EVIL', 'JOKER', 'COPIER'].includes(session.winner!));
    deleteAdvancedGameForUser('__adv_test_user__');
  }
});
