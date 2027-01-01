import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceAdvancedFromMorning,
  createAdvancedGameSession,
  deleteAdvancedGameForUser,
  evaluateAdvancedWinCondition,
  resolveAdvancedNightPhase,
  startAdvancedNightPhase,
  submitJudgeAction,
  type AdvancedGameSession,
} from './advancedGameEngine.ts';
import {
  advanceFromMorning,
  advanceFromVoteResult,
  advanceNightTurnStep,
  createGameSession,
  deleteGameForUser,
  evaluateBasicWinCondition,
  projectClientGameState,
  resolveNightPhase,
  startNightPhase,
  submitHumanNightAction,
  submitHumanVote,
  type GameSession,
} from './gameEngine.ts';
import type { AdvancedRoleId, AnyRoleId, DifficultyId, RoleId } from '../src/shared/types.ts';

function makeBasicFixture(roles: RoleId[], humanIndex = 0): GameSession {
  const session = createGameSession('__wc_basic_test__', 'Tester', roles.length, 'NORMAL');
  session.recorded = true;
  for (let i = 0; i < session.players.length; i += 1) {
    const p = session.players[i];
    const role = roles[i] ?? 'VILLAGER';
    p.isHuman = i === humanIndex;
    p.role = role;
    p.team = role === 'PEMBUNUH' ? 'EVIL' : role === 'JOKER' ? 'NEUTRAL' : 'GOOD';
    p.alive = true;
  }
  return session;
}

function makeAdvFixture(
  selectedAdv: AdvancedRoleId[],
  roles: AnyRoleId[],
  aliveMask: boolean[],
  humanIndex = 0,
): AdvancedGameSession {
  const total = Math.max(12, roles.length);
  const session = createAdvancedGameSession(
    '__wc_adv_test__',
    'Tester',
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
    p.originalRole = role;
    p.team =
      role === 'PEMBUNUH' || role === 'DEVIL' || role === 'ENVIOUS'
        ? 'EVIL'
        : role === 'JOKER' || role === 'COPIER' || role === 'THIEF'
        ? 'NEUTRAL'
        : 'GOOD';
    p.alive = i < roles.length ? (aliveMask[i] ?? false) : false;
    p.enviousState = role === 'ENVIOUS' ? 'ENVIOUS' : null;
    p.enviousNightsSpent = 0;
    p.enviousLovedPlayerId = null;
  }
  return session;
}

function clearNightActions(session: AdvancedGameSession): void {
  session.pendingNightActions = {
    guardianTargetId: null,
    devilTargetId: null,
    pembunuhTargetId: null,
    doktorTargetId: null,
    detektifTargetId: null,
    peramalWantsPredict: false,
    peramalTargetId: null,
    peramalPredictedTeam: null,
    copierTargetId: null,
    enviousLovedTargetId: null,
  };
  session.guardianCurrentProtectedId = null;
  session.guardianBrokenByDevilThisNight = false;
  session.devilBondTargetId = null;
  session.enviousResetTonightIds = new Set();
}

test('BASIC MODE: Good wins when Killer eliminated while Joker is still alive; Evil wins at 3 alive (1 Evil + 2 others)', () => {
  // Good wins with Joker alive
  const s1 = makeBasicFixture(['PEMBUNUH', 'DOKTOR', 'DETEKTIF', 'PERAMAL', 'JOKER', 'VILLAGER']);
  s1.players[0].alive = false; // Killer dead
  assert.equal(evaluateBasicWinCondition(s1)?.winner, 'GOOD');

  // 1 Killer + 3 others (4 alive) -> continues
  const s2 = makeBasicFixture(['PEMBUNUH', 'DOKTOR', 'JOKER', 'VILLAGER', 'DETEKTIF', 'PERAMAL']);
  s2.players[4].alive = false;
  s2.players[5].alive = false;
  assert.equal(evaluateBasicWinCondition(s2), null, '1 Evil with 4 alive must NOT win');

  // 1 Killer + 2 Good (3 alive) -> Evil wins
  s2.players[2].alive = false; // kill Joker
  assert.equal(evaluateBasicWinCondition(s2)?.winner, 'EVIL');

  // 1 Killer + 1 Good + 1 Joker (3 alive) -> Evil wins (Neutral counts as other, NOT Evil)
  const s3 = makeBasicFixture(['PEMBUNUH', 'DOKTOR', 'JOKER', 'VILLAGER', 'DETEKTIF', 'PERAMAL']);
  s3.players[3].alive = false;
  s3.players[4].alive = false;
  s3.players[5].alive = false;
  assert.equal(evaluateBasicWinCondition(s3)?.winner, 'EVIL');

  // Night resolution: Detective shoots Killer -> Good wins even with Joker alive
  const s4 = makeBasicFixture(['DETEKTIF', 'PEMBUNUH', 'DOKTOR', 'PERAMAL', 'JOKER', 'VILLAGER']);
  startNightPhase(s4);
  s4.pendingNightActions.detektifTargetId = s4.players[1].id;
  resolveNightPhase(s4);
  assert.equal(s4.phase, 'FINISHED');
  assert.equal(s4.winner, 'GOOD');
  assert.equal(s4.players[4].alive, true, 'Joker did not need to be eliminated');

  // Night resolution: Detective shoots Joker -> Joker wins individually
  const s5 = makeBasicFixture(['DETEKTIF', 'PEMBUNUH', 'DOKTOR', 'PERAMAL', 'JOKER', 'VILLAGER']);
  startNightPhase(s5);
  s5.pendingNightActions.detektifTargetId = s5.players[4].id;
  resolveNightPhase(s5);
  assert.equal(s5.phase, 'FINISHED');
  assert.equal(s5.winner, 'JOKER');

  // Vote elimination: Joker gets highest votes -> Joker wins individually
  const s6 = makeBasicFixture(['VILLAGER', 'PEMBUNUH', 'DOKTOR', 'PERAMAL', 'JOKER', 'DETEKTIF'], 0);
  s6.players[5].alive = false; // Detective dead -> voting opens
  s6.phase = 'VOTING';
  s6.votes = {};
  for (const p of s6.players) {
    if (p.alive && p.id !== s6.players[4].id && !p.isHuman) {
      s6.votes[p.id] = s6.players[4].id; // everyone votes Joker
    }
  }
  const voteRes = submitHumanVote(s6, s6.players[4].id);
  assert.equal(voteRes.ok, true);
  assert.equal(s6.phase, 'FINISHED');
  assert.equal(s6.winner, 'JOKER');

  deleteGameForUser('__wc_basic_test__');
});

test('ADVANCED MODE — Killer + Devil: 2 Evil wins at 4 alive, 1 Evil wins at 3 alive, killing Killer alone does NOT win', () => {
  // 2 Evil (Killer + Devil) + 3 others = 5 alive -> continues
  const s1 = makeAdvFixture(
    ['DEVIL'],
    ['PEMBUNUH', 'DEVIL', 'DOKTOR', 'VILLAGER', 'JOKER', 'DETEKTIF', 'PERAMAL'],
    [true, true, true, true, true, false, false],
  );
  assert.equal(evaluateAdvancedWinCondition(s1), null, '2 Evil with 5 alive must continue');

  // 2 Evil (Killer + Devil) + 2 Good = 4 alive -> Evil wins
  s1.players[4].alive = false; // remove Joker -> 2 Evil + 2 Good
  assert.equal(evaluateAdvancedWinCondition(s1)?.winner, 'EVIL');

  // 2 Evil (Killer + Devil) + 1 Good + 1 Joker (Neutral) = 4 alive -> Evil wins
  s1.players[3].alive = false;
  s1.players[4].alive = true;
  assert.equal(evaluateAdvancedWinCondition(s1)?.winner, 'EVIL');

  // 2 Evil (Killer + Devil) + 1 Good + 1 Copier (Neutral) = 4 alive -> Evil wins
  const sCopier4 = makeAdvFixture(
    ['DEVIL', 'COPIER'],
    ['PEMBUNUH', 'DEVIL', 'DOKTOR', 'COPIER', 'DETEKTIF', 'PERAMAL', 'JOKER'],
    [true, true, true, true, false, false, false],
  );
  assert.equal(evaluateAdvancedWinCondition(sCopier4)?.winner, 'EVIL');

  // Killing Killer while Devil is alive (4 alive: Devil + Doctor + Detective + Joker) -> continues!
  const s2 = makeAdvFixture(
    ['DEVIL'],
    ['DETEKTIF', 'PEMBUNUH', 'DEVIL', 'DOKTOR', 'JOKER', 'PERAMAL'],
    [true, true, true, true, true, false],
  );
  startAdvancedNightPhase(s2);
  clearNightActions(s2);
  s2.pendingNightActions.detektifTargetId = s2.players[1].id; // Detective shoots Killer
  resolveAdvancedNightPhase(s2);
  assert.equal(s2.players[1].alive, false, 'Killer should be dead');
  assert.equal(s2.phase, 'MORNING_REPORT', 'Must NOT declare Good win while Devil is alive');
  assert.equal(s2.winner, null);

  // Killing Devil with 3 remaining (Killer + 2 Good) -> 1 Evil + 2 others = 3 alive -> Evil wins!
  const s3 = makeAdvFixture(
    ['DEVIL'],
    ['DETEKTIF', 'PEMBUNUH', 'DEVIL', 'DOKTOR', 'JOKER', 'PERAMAL'],
    [true, true, true, true, false, false],
  );
  startAdvancedNightPhase(s3);
  clearNightActions(s3);
  s3.pendingNightActions.detektifTargetId = s3.players[2].id; // Detective shoots Devil (no bond)
  resolveAdvancedNightPhase(s3);
  assert.equal(s3.phase, 'FINISHED');
  assert.equal(s3.winner, 'EVIL', '1 Evil remaining with 3 alive must win for Evil');

  // Wrong Judge verdict dropping 5 -> 4 alive with 2 Evil -> Evil wins immediately!
  const s4 = makeAdvFixture(
    ['DEVIL', 'JUDGE'],
    ['JUDGE', 'VILLAGER', 'PEMBUNUH', 'DEVIL', 'DOKTOR', 'JOKER', 'DETEKTIF', 'PERAMAL'],
    [true, true, true, true, true, false, false, false],
    0,
  );
  s4.phase = 'MORNING_REPORT';
  advanceAdvancedFromMorning(s4);
  const verdict = submitJudgeAction(s4, { action: 'JUDGE', targetId: s4.players[1].id });
  assert.equal(verdict.ok, true);
  assert.equal(s4.players[0].alive, false, 'Judge died wrongly');
  assert.equal(s4.phase, 'FINISHED');
  assert.equal(s4.winner, 'EVIL', '2 Evil with 4 alive after wrong Judge verdict must win for Evil');

  deleteAdvancedGameForUser('__wc_adv_test__');
});

test('ADVANCED MODE — Copier: blocks Good win, not treated as Evil, cascades death before win check, follows target win/loss', () => {
  // 1 Evil + 1 Copier + 2 Good = 4 alive -> Copier is NOT Evil, so must NOT trigger 2-Evil win!
  const s1 = makeAdvFixture(
    ['COPIER'],
    ['PEMBUNUH', 'COPIER', 'DOKTOR', 'VILLAGER', 'DETEKTIF', 'PERAMAL', 'JOKER'],
    [true, true, true, true, false, false, false],
  );
  assert.equal(evaluateAdvancedWinCondition(s1), null, 'Copier must NOT be counted as Evil');

  // All Evil dead, Copier alive -> Good must NOT win yet!
  s1.players[0].alive = false;
  assert.equal(evaluateAdvancedWinCondition(s1), null, 'Good must NOT win while Copier is alive');

  // Copier eliminated while Joker is still alive -> Good wins!
  s1.players[1].alive = false;
  s1.players[6].alive = true; // Joker alive
  assert.equal(evaluateAdvancedWinCondition(s1)?.winner, 'GOOD');

  // Copier follows Evil target's victory (winner stays EVIL, Copier wins alongside Evil!)
  const s2 = makeAdvFixture(
    ['DEVIL', 'COPIER'],
    ['COPIER', 'PEMBUNUH', 'DEVIL', 'VILLAGER', 'DOKTOR', 'DETEKTIF', 'PERAMAL', 'JOKER'],
    [true, true, true, true, false, false, false, false],
    0,
  );
  s2.copierTargetId = s2.players[1].id; // Copier chose Killer (EVIL)
  startAdvancedNightPhase(s2);
  clearNightActions(s2);
  resolveAdvancedNightPhase(s2);
  assert.equal(s2.phase, 'FINISHED');
  assert.equal(s2.winner, 'EVIL', 'Evil Team wins with 2 Evil + 2 others (4 alive)');
  assert.equal(s2.copierWinnerName, s2.players[0].name, 'Copier follows Evil target victory');
  assert.equal(s2.winnerReason?.includes('turut MENANG'), true);

  // Copier follows Good target's defeat when Evil wins
  const s3 = makeAdvFixture(
    ['DEVIL', 'COPIER'],
    ['COPIER', 'PEMBUNUH', 'DEVIL', 'VILLAGER', 'DOKTOR', 'DETEKTIF', 'PERAMAL', 'JOKER'],
    [true, true, true, true, false, false, false, false],
    0,
  );
  s3.copierTargetId = s3.players[3].id; // Copier chose Villager (GOOD)
  startAdvancedNightPhase(s3);
  clearNightActions(s3);
  resolveAdvancedNightPhase(s3);
  assert.equal(s3.phase, 'FINISHED');
  assert.equal(s3.winner, 'EVIL');
  assert.equal(s3.copierWinnerName, null, 'Copier follows Good target defeat');
  assert.equal(s3.winnerReason?.includes('turut KALAH'), true);

  // Death cascade before win check: Killer kills last Good player copied by Copier -> 5 -> 3 with 2 Evil -> Evil wins!
  const s4 = makeAdvFixture(
    ['DEVIL', 'COPIER'],
    ['COPIER', 'PEMBUNUH', 'DEVIL', 'VILLAGER', 'DOKTOR', 'DETEKTIF', 'PERAMAL', 'JOKER'],
    [true, true, true, true, true, false, false, false],
    0,
  );
  s4.copierTargetId = s4.players[3].id; // Copier linked to Villager
  startAdvancedNightPhase(s4);
  clearNightActions(s4);
  s4.pendingNightActions.pembunuhTargetId = s4.players[3].id; // Killer kills Villager -> Copier cascades dead too!
  resolveAdvancedNightPhase(s4);
  assert.equal(s4.players[3].alive, false);
  assert.equal(s4.players[0].alive, false, 'Copier died in cascade');
  assert.equal(s4.phase, 'FINISHED');
  assert.equal(s4.winner, 'EVIL', 'Cascade from 5 -> 3 with 2 Evil wins for Evil');

  // Copier follows Joker victory when Joker is shot by Detective (if Copier died with Joker)
  const s5 = makeAdvFixture(
    ['COPIER'],
    ['COPIER', 'JOKER', 'DETEKTIF', 'PEMBUNUH', 'DOKTOR', 'PERAMAL'],
    [true, true, true, true, true, true],
    0,
  );
  s5.copierTargetId = s5.players[1].id; // Joker
  startAdvancedNightPhase(s5);
  clearNightActions(s5);
  s5.pendingNightActions.detektifTargetId = s5.players[1].id; // Detective shoots Joker
  resolveAdvancedNightPhase(s5);
  assert.equal(s5.players[1].alive, false);
  assert.equal(s5.players[0].alive, false, 'Copier died with Joker');
  assert.equal(s5.phase, 'FINISHED');
  assert.equal(s5.winner, 'JOKER');
  assert.equal(s5.copierWinnerName, s5.players[0].name, 'Copier follows Joker win');

  deleteAdvancedGameForUser('__wc_adv_test__');
});

test('ADVANCED MODE — Envious: ENVIOUS state counts as Evil, LOVING state counts as Good, reset re-evaluates win conditions', () => {
  // Envious (ENVIOUS = Evil) + Killer = 2 Evil at 4 alive -> Evil wins!
  const s1 = makeAdvFixture(
    ['ENVIOUS'],
    ['ENVIOUS', 'PEMBUNUH', 'DOKTOR', 'VILLAGER', 'DETEKTIF', 'PERAMAL', 'JOKER'],
    [true, true, true, true, false, false, false],
  );
  assert.equal(s1.players[0].team, 'EVIL');
  assert.equal(evaluateAdvancedWinCondition(s1)?.winner, 'EVIL');

  // Killing Killer while Envious is ENVIOUS -> Good must NOT win! (With 3 alive: Envious + 2 Good -> Evil wins!)
  s1.players[1].alive = false;
  assert.equal(
    evaluateAdvancedWinCondition(s1)?.winner,
    'EVIL',
    '1 Evil (Envious) with 3 alive wins for Evil, never Good',
  );
  // With 4 alive: Envious + Doktor + Villager + Detektif -> continues!
  s1.players[4].alive = true;
  assert.equal(evaluateAdvancedWinCondition(s1), null, '1 Evil (Envious) with 4 alive must continue');

  // Envious in LOVING state counts as GOOD: Killer + Envious(LOVING) + 2 Good = 4 alive -> continues!
  s1.players[1].alive = true; // Killer back alive
  s1.players[4].alive = false; // 4 alive: Killer, Envious(LOVING), Doktor, Villager
  s1.players[0].enviousState = 'LOVING';
  s1.players[0].team = 'GOOD';
  s1.players[0].enviousLovedPlayerId = s1.players[2].id; // loves Doktor
  assert.equal(
    evaluateAdvancedWinCondition(s1),
    null,
    '1 Evil (Killer) + Envious(LOVING) + 2 Good = 4 alive must continue',
  );

  // If Killer is eliminated while Envious is LOVING (and no Copier) -> Good wins!
  s1.players[1].alive = false;
  assert.equal(evaluateAdvancedWinCondition(s1)?.winner, 'GOOD');

  // Simultaneous cascade: Detective shoots Killer on SAME night Killer kills Envious's loved player!
  // -> Envious resets to ENVIOUS (Evil) immediately -> Good does NOT win!
  const s2 = makeAdvFixture(
    ['ENVIOUS'],
    ['ENVIOUS', 'PEMBUNUH', 'DOKTOR', 'DETEKTIF', 'VILLAGER', 'PERAMAL', 'JOKER'],
    [true, true, true, true, true, true, false],
  );
  s2.players[0].enviousState = 'LOVING';
  s2.players[0].team = 'GOOD';
  s2.players[0].enviousLovedPlayerId = s2.players[2].id; // loves Doktor
  startAdvancedNightPhase(s2);
  clearNightActions(s2);
  s2.pendingNightActions.pembunuhTargetId = s2.players[2].id; // Killer kills loved Doktor
  s2.pendingNightActions.detektifTargetId = s2.players[1].id; // Detective shoots Killer
  resolveAdvancedNightPhase(s2);
  assert.equal(s2.players[1].alive, false, 'Killer died');
  assert.equal(s2.players[2].alive, false, 'Loved Doktor died');
  assert.equal(s2.players[0].enviousState, 'ENVIOUS', 'Envious must reset to ENVIOUS');
  assert.equal(s2.players[0].team, 'EVIL', 'Envious must become Evil');
  assert.equal(s2.phase, 'MORNING_REPORT', 'Good must NOT win because Envious reverted to Evil (4 alive: Envious, Detektif, Villager, Peramal)');

  // Loved player dies leaving Killer + Envious(now EVIL) + 2 others = 4 alive -> Evil wins immediately!
  const s3 = makeAdvFixture(
    ['ENVIOUS'],
    ['ENVIOUS', 'PEMBUNUH', 'DOKTOR', 'DETEKTIF', 'VILLAGER', 'PERAMAL', 'JOKER'],
    [true, true, true, true, true, false, false],
  );
  s3.players[0].enviousState = 'LOVING';
  s3.players[0].team = 'GOOD';
  s3.players[0].enviousLovedPlayerId = s3.players[2].id; // loves Doktor
  startAdvancedNightPhase(s3);
  clearNightActions(s3);
  s3.pendingNightActions.pembunuhTargetId = s3.players[2].id; // Kills Doktor -> 4 alive with Killer + Envious(now Evil)
  resolveAdvancedNightPhase(s3);
  assert.equal(s3.phase, 'FINISHED');
  assert.equal(s3.winner, 'EVIL', 'Envious reverting to Evil creates 2 Evil at 4 alive -> Evil wins immediately');

  deleteAdvancedGameForUser('__wc_adv_test__');
});

test('ADVANCED MODE — Combined Killer + Devil + Copier + Joker + Envious interactions', () => {
  // All 3 Evil alive (Killer + Devil + Envious(ENVIOUS)) + Joker + Copier = 5 alive -> safety threshold triggers Evil win
  const s1 = makeAdvFixture(
    ['DEVIL', 'COPIER', 'ENVIOUS'],
    ['PEMBUNUH', 'DEVIL', 'ENVIOUS', 'COPIER', 'JOKER', 'DOKTOR', 'DETEKTIF', 'PERAMAL'],
    [true, true, true, true, true, false, false, false],
  );
  assert.equal(evaluateAdvancedWinCondition(s1)?.winner, 'EVIL');

  // Remove Devil -> 2 Evil (Killer + Envious) + Copier + Joker + Doktor = 5 alive -> continues!
  s1.players[1].alive = false;
  s1.players[5].alive = true;
  assert.equal(evaluateAdvancedWinCondition(s1), null, '2 Evil + 3 others = 5 alive must continue');

  // Remove Doktor -> 2 Evil (Killer + Envious) + Copier + Joker = 4 alive -> Evil wins!
  s1.players[5].alive = false;
  assert.equal(evaluateAdvancedWinCondition(s1)?.winner, 'EVIL');

  // Remove Killer & Envious (all Evil dead) while Copier & Joker are alive -> Good does NOT win yet!
  s1.players[0].alive = false;
  s1.players[2].alive = false;
  assert.equal(evaluateAdvancedWinCondition(s1), null, 'Good cannot win while Copier is alive');

  // Remove Copier while Joker stays alive -> Good wins!
  s1.players[3].alive = false;
  assert.equal(evaluateAdvancedWinCondition(s1)?.winner, 'GOOD', 'Joker does not block Good win');

  deleteAdvancedGameForUser('__wc_adv_test__');
});

test('BASIC MODE — Full simulated bot matches finish cleanly across EASY, NORMAL, HARD', () => {
  for (const difficulty of ['EASY', 'NORMAL', 'HARD'] as DifficultyId[]) {
    const session = createGameSession('__wc_basic_test__', 'Tester', 6, difficulty);
    session.recorded = true;
    startNightPhase(session);
    let safety = 0;
    while (session.phase !== 'FINISHED' && safety < 250) {
      safety += 1;
      const view = projectClientGameState(session);
      if (session.phase === 'NIGHT_ACTION') {
        if (view.nightPrompt) {
          if (view.myRole === 'PERAMAL') {
            submitHumanNightAction(session, { skip: true });
          } else {
            const target = view.nightPrompt.validTargets[0];
            submitHumanNightAction(session, { targetId: target?.id ?? null });
          }
        } else {
          advanceNightTurnStep(session);
        }
      } else if (session.phase === 'MORNING_REPORT') {
        advanceFromMorning(session);
      } else if (session.phase === 'VOTING') {
        const target = view.players.find((p) => p.alive && !p.isHuman);
        submitHumanVote(session, view.canVote ? target?.id ?? null : null);
      } else if (session.phase === 'VOTE_RESULT') {
        advanceFromVoteResult(session);
      }
    }
    assert.equal(session.phase, 'FINISHED', `Basic ${difficulty} match did not finish`);
    assert.ok(['GOOD', 'EVIL', 'JOKER'].includes(session.winner!));
    deleteGameForUser('__wc_basic_test__');
  }
});
