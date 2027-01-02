import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import type { AdvancedRoleId, AnyNightSequenceRole, AnyRoleId } from '../src/shared/types.ts';

// Isolated temp store so real user data is never touched.
const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'werewolf-thief-audit-'));
process.env.WEREWOLF_DATA_DIR = TMP_DIR;

const { createUser, findUserById, selectFreePlan } = await import('./store.ts');
const {
  __onlineTestInternals,
  createOnlineRoomForUser,
  joinOnlineRoomById,
} = await import('./onlineManager.ts');
const {
  createAdvancedGameSession,
  executeThiefSteal,
  startAdvancedNightPhase,
  submitAdvancedHumanNightAction,
} = await import('./advancedGameEngine.ts');
const {
  createGameSession,
  startNightPhase,
  submitHumanNightAction,
} = await import('./gameEngine.ts');

const ALL_ADV_ROLES: AdvancedRoleId[] = [
  'THIEF',
  'GUARDIAN',
  'DEVIL',
  'JUDGE',
  'ENVIOUS',
  'COPIER',
];

function makeUnlockedUser(label: string) {
  const user = createUser(
    `Audit ${label}`,
    `audit_${label}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    'StrongPassword!123',
  );
  selectFreePlan(user.id);
  const full = findUserById(user.id)!;
  for (const r of ALL_ADV_ROLES) {
    full.advancedRoleCharacters[r] = {
      ...full.advancedRoleCharacters[r],
      unlocked: true,
      probability: 100,
    };
  }
  return full;
}

function setupOnlineAdvancedRoom(opts?: {
  selectedRoles?: AdvancedRoleId[];
  maxPlayers?: number;
  humanCount?: number;
  thiefUser?: ReturnType<typeof makeUnlockedUser>;
}) {
  const selectedRoles = opts?.selectedRoles ?? ['THIEF', 'GUARDIAN', 'DEVIL', 'JUDGE', 'ENVIOUS', 'COPIER'];
  const maxPlayers = opts?.maxPlayers ?? 13;
  const humanCount = opts?.humanCount ?? 2;
  const creator = opts?.thiefUser ?? makeUnlockedUser('host');
  const created = createOnlineRoomForUser(creator.id, {
    roomType: 'HUMANS_AND_BOTS',
    gameMode: 'ADVANCED',
    maxPlayers,
    isPublic: true,
    selectedAdvancedRoles: selectedRoles,
  });
  assert.equal(created.ok, true, created.ok ? '' : created.error);
  const roomId = created.snapshot.roomId;

  const users = [creator];
  for (let i = 1; i < humanCount; i++) {
    const u = makeUnlockedUser(`h${i}`);
    const joined = joinOnlineRoomById(u.id, roomId);
    assert.equal(joined.ok, true, joined.ok ? '' : joined.error);
    users.push(u);
  }

  const started = __onlineTestInternals.forceStartMatch(roomId);
  assert.equal(started.ok, true, started.ok ? '' : started.error);

  const room = __onlineTestInternals.getRoomById(roomId)!;
  assert.ok(room && room.match);
  return { room, roomId, users, creator };
}

function assignExactRoles(room: NonNullable<ReturnType<typeof __onlineTestInternals.getRoomById>>, roleBySeatIdx: Record<number, AnyRoleId>) {
  room.seats.forEach((s, idx) => {
    const role = roleBySeatIdx[idx] ?? 'VILLAGER';
    s.role = role;
    s.originalRole = role;
    s.alive = true;
    s.enviousState = role === 'ENVIOUS' ? 'ENVIOUS' : null;
    s.enviousNightsSpent = 0;
    s.enviousLovedPlayerId = null;
    s.enviousBanner = null;
    s.team =
      role === 'PEMBUNUH' || role === 'DEVIL' || role === 'ENVIOUS'
        ? 'EVIL'
        : role === 'JOKER' || role === 'COPIER' || role === 'THIEF'
          ? 'NEUTRAL'
          : 'GOOD';
  });
}

function advanceMatchToRole(
  room: NonNullable<ReturnType<typeof __onlineTestInternals.getRoomById>>,
  targetRole: AnyNightSequenceRole,
) {
  const m = room.match!;
  const targetIdx = m.nightSequence.indexOf(targetRole);
  assert.ok(targetIdx >= 0, `Role ${targetRole} missing from night sequence ${m.nightSequence.join(',')}`);
  m.nightTurnIndex = targetIdx;
  m.nightTurnStatuses[targetRole] = 'WAITING';
  __onlineTestInternals.advanceToCurrentNightTurn(room.roomId);
}

test.after(() => {
  __onlineTestInternals.resetAll();
  fs.rmSync(TMP_DIR, { recursive: true, force: true });
});

test('1 & 11. Online Thief steals Killer -> NOT blocked, receives Killer prompt & executes kill same night', () => {
  try {
    const { room, roomId, creator } = setupOnlineAdvancedRoom();
    assignExactRoles(room, {
      0: 'THIEF',
      1: 'PEMBUNUH',
      2: 'DOKTOR',
      3: 'DETEKTIF',
      4: 'PERAMAL',
      5: 'JOKER',
      6: 'GUARDIAN',
      7: 'DEVIL',
      8: 'JUDGE',
      9: 'ENVIOUS',
      10: 'COPIER',
      11: 'VILLAGER',
      12: 'VILLAGER',
    });
    const thiefSeat = room.seats[0];
    const origKillerSeat = room.seats[1];
    const victimSeat = room.seats[11];

    __onlineTestInternals.startNightRound(roomId);
    assert.equal(room.match!.nightSequence[0], 'THIEF');

    // Thief prompt visible before stealing
    const thiefSnapBefore = __onlineTestInternals.buildSnapshot(roomId, creator.id)!;
    assert.equal(thiefSnapBefore.myRole, 'THIEF');
    assert.equal(thiefSnapBefore.nightPrompt?.role, 'THIEF');
    assert.equal(thiefSnapBefore.nightActionSubmitted, false);

    // Thief cannot skip when valid targets exist
    const skipAttempt = __onlineTestInternals.applyNightAction(roomId, creator.id, { skip: true });
    assert.equal(skipAttempt.ok, false);

    // Thief steals Killer
    const stealRes = __onlineTestInternals.applyNightAction(roomId, creator.id, { targetId: origKillerSeat.id });
    assert.equal(stealRes.ok, true);

    assert.equal(thiefSeat.role, 'PEMBUNUH');
    assert.equal(thiefSeat.team, 'EVIL');
    assert.equal(origKillerSeat.role, 'VILLAGER');
    assert.equal(origKillerSeat.team, 'GOOD');
    assert.deepEqual(room.match!.thiefAttemptedSeatIds, [origKillerSeat.id]);
    assert.deepEqual(room.match!.thiefFormerSeatIds, [thiefSeat.id]);

    // Advance straight to PEMBUNUH turn later the SAME night
    advanceMatchToRole(room, 'PEMBUNUH');
    const killerSnap = __onlineTestInternals.buildSnapshot(roomId, creator.id)!;
    assert.equal(killerSnap.myRole, 'PEMBUNUH');
    assert.equal(killerSnap.myTeam, 'EVIL');
    assert.equal(killerSnap.nightActionSubmitted, false, 'Transformed player MUST NOT be blocked by earlier Thief submission');
    assert.equal(killerSnap.nightPrompt?.role, 'PEMBUNUH');
    assert.ok(killerSnap.nightPrompt!.validTargets.some((t) => t.id === victimSeat.id));

    // Transformed player executes Killer kill successfully
    const killRes = __onlineTestInternals.applyNightAction(roomId, creator.id, { targetId: victimSeat.id });
    assert.equal(killRes.ok, true);
    assert.equal(room.match!.pendingNight.killerTargetId, victimSeat.id);

    // Cannot act twice for PEMBUNUH
    const dupKill = __onlineTestInternals.applyNightAction(roomId, creator.id, { targetId: room.seats[12].id });
    assert.equal(dupKill.ok, false);

    // Original Killer (now Villager) cannot act as Killer
    const oldKillerAct = __onlineTestInternals.applyNightActionBySeat(roomId, origKillerSeat.id, { targetId: victimSeat.id });
    assert.equal(oldKillerAct.ok, false);
  } finally {
    __onlineTestInternals.resetAll();
  }
});

test('2-8. Online Thief steals Doctor, Detective, Seer, Guardian, Devil, Copier & Judge cleanly', () => {
  const cases: Array<{
    stolenRole: AdvancedRoleId | 'DOKTOR' | 'DETEKTIF' | 'PERAMAL';
    expectedTeam: 'GOOD' | 'EVIL' | 'NEUTRAL';
    isNightRole: boolean;
    extraCheck?: (room: NonNullable<ReturnType<typeof __onlineTestInternals.getRoomById>>, creatorId: string) => void;
  }> = [
    { stolenRole: 'DOKTOR', expectedTeam: 'GOOD', isNightRole: true },
    { stolenRole: 'DETEKTIF', expectedTeam: 'GOOD', isNightRole: true },
    { stolenRole: 'PERAMAL', expectedTeam: 'GOOD', isNightRole: true },
    { stolenRole: 'GUARDIAN', expectedTeam: 'GOOD', isNightRole: true },
    { stolenRole: 'DEVIL', expectedTeam: 'EVIL', isNightRole: true },
    {
      stolenRole: 'COPIER',
      expectedTeam: 'NEUTRAL',
      isNightRole: true,
      extraCheck: (room) => {
        const copierSeats = room.seats.filter((s) => s.role === 'COPIER');
        assert.equal(copierSeats.length, 1, 'No duplicate Copier seats allowed');
        assert.equal(room.match!.copierOwnerSeatId, room.seats[0].id);
        assert.ok(room.match!.copierTargetId);
      },
    },
    {
      stolenRole: 'JUDGE',
      expectedTeam: 'GOOD',
      isNightRole: false,
      extraCheck: (room, creatorId) => {
        // Kill Detective and enter voting -> transformed Thief (now Judge) gets Judge prompt!
        const det = room.seats.find((s) => s.role === 'DETEKTIF')!;
        det.alive = false;
        __onlineTestInternals.startVotingPhase(room.roomId);
        const snap = __onlineTestInternals.buildSnapshot(room.roomId, creatorId)!;
        assert.equal(snap.myRole, 'JUDGE');
        assert.equal(snap.judgePrompt?.active, true);
        assert.equal(snap.judgePrompt?.kind, 'DECISION');
      },
    },
  ];

  for (const tc of cases) {
    try {
      const { room, roomId, creator } = setupOnlineAdvancedRoom();
      assignExactRoles(room, {
        0: 'THIEF',
        1: 'PEMBUNUH',
        2: 'DOKTOR',
        3: 'DETEKTIF',
        4: 'PERAMAL',
        5: 'JOKER',
        6: 'GUARDIAN',
        7: 'DEVIL',
        8: 'JUDGE',
        9: 'ENVIOUS',
        10: 'COPIER',
        11: 'VILLAGER',
        12: 'VILLAGER',
      });
      const targetSeat = room.seats.find((s) => s.role === tc.stolenRole)!;
      assert.ok(targetSeat);

      __onlineTestInternals.startNightRound(roomId);
      const stealRes = __onlineTestInternals.applyNightAction(roomId, creator.id, { targetId: targetSeat.id });
      assert.equal(stealRes.ok, true, `Stealing ${tc.stolenRole} failed`);
      assert.equal(room.seats[0].role, tc.stolenRole);
      assert.equal(room.seats[0].team, tc.expectedTeam);
      assert.equal(targetSeat.role, 'VILLAGER');
      assert.equal(targetSeat.team, 'GOOD');

      if (tc.isNightRole) {
        const nightRole = tc.stolenRole as AnyNightSequenceRole;
        advanceMatchToRole(room, nightRole);
        const snap = __onlineTestInternals.buildSnapshot(roomId, creator.id)!;
        assert.equal(snap.nightActionSubmitted, false, `${tc.stolenRole} must not be locked after Thief steal`);
        assert.equal(snap.nightPrompt?.role, tc.stolenRole);
        const actTarget = room.seats[11];
        const actRes =
          nightRole === 'PERAMAL'
            ? __onlineTestInternals.applyNightAction(roomId, creator.id, {
                skip: false,
                wantsPredict: true,
                targetId: actTarget.id,
                predictedTeam: 'EVIL',
              })
            : __onlineTestInternals.applyNightAction(roomId, creator.id, {
                skip: false,
                targetId: actTarget.id,
              });
        assert.equal(actRes.ok, true, `${tc.stolenRole} action failed`);
      }

      tc.extraCheck?.(room, creator.id);
    } finally {
      __onlineTestInternals.resetAll();
    }
  }
});

test('9. Online Thief steals Envious -> fresh Evil ENVIOUS (0/3), old Envious becomes clean Villager', () => {
  try {
    const { room, roomId, creator } = setupOnlineAdvancedRoom();
    assignExactRoles(room, {
      0: 'THIEF',
      1: 'PEMBUNUH',
      2: 'DOKTOR',
      3: 'DETEKTIF',
      4: 'PERAMAL',
      5: 'JOKER',
      6: 'GUARDIAN',
      7: 'DEVIL',
      8: 'JUDGE',
      9: 'ENVIOUS',
      10: 'COPIER',
      11: 'VILLAGER',
      12: 'VILLAGER',
    });
    const oldEnvious = room.seats[9];
    oldEnvious.enviousState = 'LOVING';
    oldEnvious.team = 'GOOD';
    oldEnvious.enviousNightsSpent = 3;
    oldEnvious.enviousLovedPlayerId = room.seats[11].id;
    oldEnvious.enviousBanner = 'ENTERED_LOVING';

    __onlineTestInternals.startNightRound(roomId);
    const stealRes = __onlineTestInternals.applyNightAction(roomId, creator.id, { targetId: oldEnvious.id });
    assert.equal(stealRes.ok, true);

    assert.equal(room.seats[0].role, 'ENVIOUS');
    assert.equal(room.seats[0].team, 'EVIL');
    assert.equal(room.seats[0].enviousState, 'ENVIOUS');
    assert.equal(room.seats[0].enviousNightsSpent, 0);
    assert.equal(room.seats[0].enviousLovedPlayerId, null);

    assert.equal(oldEnvious.role, 'VILLAGER');
    assert.equal(oldEnvious.team, 'GOOD');
    assert.equal(oldEnvious.enviousState, null);
    assert.equal(oldEnvious.enviousNightsSpent, 0);
    assert.equal(oldEnvious.enviousLovedPlayerId, null);
    assert.equal(oldEnvious.enviousBanner, null);

    advanceMatchToRole(room, 'ENVIOUS');
    const snap = __onlineTestInternals.buildSnapshot(roomId, creator.id)!;
    assert.equal(snap.nightPrompt?.role, 'ENVIOUS');
    assert.equal(snap.nightActionSubmitted, false);
    const actRes = __onlineTestInternals.applyNightAction(roomId, creator.id, { skip: true });
    assert.equal(actRes.ok, true);
    assert.equal(room.seats[0].enviousNightsSpent, 1);
  } finally {
    __onlineTestInternals.resetAll();
  }
});

test('10. Online Thief swaps with Villager -> tracks target.id, prevents A<->B loop, ends cleanly when exhausted', () => {
  try {
    const { room, roomId, users } = setupOnlineAdvancedRoom({
      selectedRoles: ['THIEF'],
      maxPlayers: 8,
      humanCount: 2,
    });
    assignExactRoles(room, {
      0: 'THIEF',
      1: 'VILLAGER',
      2: 'VILLAGER',
      3: 'PEMBUNUH',
      4: 'DOKTOR',
      5: 'DETEKTIF',
      6: 'PERAMAL',
      7: 'JOKER',
    });
    const seatA = room.seats[0];
    const seatB = room.seats[1];
    const seatC = room.seats[2];

    __onlineTestInternals.startNightRound(roomId);
    const swapAB = __onlineTestInternals.applyNightAction(roomId, users[0].id, { targetId: seatB.id });
    assert.equal(swapAB.ok, true);

    assert.equal(seatA.role, 'VILLAGER');
    assert.equal(seatB.role, 'THIEF');
    assert.deepEqual(room.match!.thiefAttemptedSeatIds, [seatB.id]);
    assert.deepEqual(room.match!.thiefFormerSeatIds, [seatA.id]);

    // Seat B MUST NOT be able to swap back to Seat A
    const snapB = __onlineTestInternals.buildSnapshot(roomId, users[1].id)!;
    assert.equal(snapB.myRole, 'THIEF');
    assert.equal(snapB.nightPrompt?.role, 'THIEF');
    assert.equal(snapB.nightPrompt!.validTargets.some((t) => t.id === seatA.id), false);
    const loopBack = __onlineTestInternals.applyNightAction(roomId, users[1].id, { targetId: seatA.id });
    assert.equal(loopBack.ok, false);

    // Exhaust remaining candidates by marking all others except C already attempted
    for (const s of room.seats) {
      if (s.id !== seatA.id && s.id !== seatB.id && s.id !== seatC.id) {
        room.match!.thiefAttemptedSeatIds.push(s.id);
      }
    }
    const swapBC = __onlineTestInternals.applyNightAction(roomId, users[1].id, { targetId: seatC.id });
    assert.equal(swapBC.ok, true);
    assert.equal(room.match!.thiefHasStolen, true, 'Thief turn must conclude cleanly when zero targets remain');
    assert.equal(room.match!.nightTurnStatuses.THIEF, 'COMPLETED');
  } finally {
    __onlineTestInternals.resetAll();
  }
});

test('12, 13, 14. Retroactive guard, duplicate action guard, and dead transformed player skipped', () => {
  try {
    const { room, roomId, creator } = setupOnlineAdvancedRoom();
    assignExactRoles(room, {
      0: 'THIEF',
      1: 'PEMBUNUH',
      2: 'DOKTOR',
      3: 'DETEKTIF',
      4: 'PERAMAL',
      5: 'JOKER',
      6: 'GUARDIAN',
      7: 'DEVIL',
      8: 'JUDGE',
      9: 'ENVIOUS',
      10: 'COPIER',
      11: 'VILLAGER',
      12: 'VILLAGER',
    });

    __onlineTestInternals.startNightRound(roomId);
    // Thief steals Guardian
    assert.equal(__onlineTestInternals.applyNightAction(roomId, creator.id, { targetId: room.seats[6].id }).ok, true);
    // Pretend Guardian turn already passed
    room.match!.nightTurnIndex = room.match!.nightSequence.indexOf('PEMBUNUH');
    room.match!.nightTurnStatuses.GUARDIAN = 'SKIPPED';
    const retro = __onlineTestInternals.applyNightAction(roomId, creator.id, { targetId: room.seats[11].id });
    assert.equal(retro.ok, false, 'Cannot act retroactively in a passed role turn');

    // Kill transformed player before their role turn -> skipped immediately with no prompt
    room.seats[0].alive = false;
    room.match!.nightTurnStatuses.GUARDIAN = 'WAITING';
    advanceMatchToRole(room, 'GUARDIAN');
    assert.equal(room.match!.nightTurnStatuses.GUARDIAN, 'SKIPPED');
    const deadSnap = __onlineTestInternals.buildSnapshot(roomId, creator.id)!;
    assert.equal(deadSnap.nightPrompt, null);
  } finally {
    __onlineTestInternals.resetAll();
  }
});

test('15. Bots handle Thief transformations cleanly (steal & Villager swap)', () => {
  try {
    const { room, roomId } = setupOnlineAdvancedRoom({
      selectedRoles: ['THIEF'],
      maxPlayers: 8,
      humanCount: 2,
    });
    assignExactRoles(room, {
      0: 'VILLAGER', // Human sits out Thief turn
      1: 'THIEF',    // Bot Thief
      2: 'VILLAGER', // Bot Villager
      3: 'PEMBUNUH',
      4: 'DOKTOR',
      5: 'DETEKTIF',
      6: 'PERAMAL',
      7: 'JOKER',
    });
    __onlineTestInternals.startNightRound(roomId);
    const botThief = room.seats[1];
    __onlineTestInternals.autoSubmitForSeat(roomId, botThief.id, 'THIEF');

    // Either swapped with a Villager or stole a special role, and attemptedSeatIds must NOT contain botThief's own id
    assert.equal(room.match!.thiefAttemptedSeatIds.includes(botThief.id), false);
    assert.ok(room.match!.thiefAttemptedSeatIds.length >= 1);
  } finally {
    __onlineTestInternals.resetAll();
  }
});

test('Dead Doctor still resolves Killer attack in Online mode + privacy leak checks', () => {
  try {
    const { room, roomId, creator } = setupOnlineAdvancedRoom({
      selectedRoles: ['THIEF'],
      maxPlayers: 8,
      humanCount: 2,
    });
    assignExactRoles(room, {
      0: 'PEMBUNUH',
      1: 'DOKTOR',
      2: 'DETEKTIF',
      3: 'PERAMAL',
      4: 'JOKER',
      5: 'THIEF',
      6: 'VILLAGER',
      7: 'VILLAGER',
    });
    const doctor = room.seats[1];
    const victim = room.seats[6];
    doctor.alive = false;

    __onlineTestInternals.startNightRound(roomId);
    room.match!.thiefHasStolen = true;
    advanceMatchToRole(room, 'PEMBUNUH');
    assert.equal(__onlineTestInternals.applyNightAction(roomId, creator.id, { targetId: victim.id }).ok, true);

    // Doctor is dead -> advancing through DOKTOR turn MUST still resolve Killer attack!
    advanceMatchToRole(room, 'DOKTOR');
    assert.equal(room.match!.nightTurnStatuses.DOKTOR, 'SKIPPED');
    assert.equal(victim.alive, false, 'Killer attack MUST resolve even when Doctor is dead');

    // Privacy check: non-Doctor must NOT see doctorSelfHealUsed
    room.match!.doctorSelfHealUsed = true;
    const killerSnap = __onlineTestInternals.buildSnapshot(roomId, creator.id)!;
    assert.equal(killerSnap.advancedStatus?.doctorSelfHealUsed, false);
  } finally {
    __onlineTestInternals.resetAll();
  }
});

test('16. Offline Advanced Thief records target.id, prevents swap loop, resets Envious, and guards Basic duplicate submit', () => {
  const user = makeUnlockedUser('offline');
  const session = createAdvancedGameSession(user.id, 'Offline Tester', 12, 'NORMAL', [
    'THIEF',
    'ENVIOUS',
    'COPIER',
    'GUARDIAN',
  ]);
  // Force roles deterministically
  const roles: AnyRoleId[] = [
    'THIEF',
    'VILLAGER',
    'PEMBUNUH',
    'DOKTOR',
    'DETEKTIF',
    'PERAMAL',
    'JOKER',
    'ENVIOUS',
    'COPIER',
    'GUARDIAN',
    'VILLAGER',
    'VILLAGER',
  ];
  session.players.forEach((p, idx) => {
    p.isHuman = idx === 0;
    p.role = roles[idx];
    p.team = roles[idx] === 'PEMBUNUH' || roles[idx] === 'ENVIOUS' ? 'EVIL' : roles[idx] === 'JOKER' || roles[idx] === 'COPIER' || roles[idx] === 'THIEF' ? 'NEUTRAL' : 'GOOD';
    p.alive = true;
  });

  startAdvancedNightPhase(session);
  const thief = session.players[0];
  const villager = session.players[1];

  // Thief swaps with Villager
  const swapRes = submitAdvancedHumanNightAction(session, { targetId: villager.id });
  assert.equal(swapRes.ok, true);
  assert.equal(session.thiefAttemptedIds.has(villager.id), true);
  assert.equal(session.thiefAttemptedIds.has(thief.id), false);
  assert.equal(session.thiefFormerHolderIds.has(thief.id), true);

  // Now Villager is Thief; human swap back to old Thief must be rejected
  thief.isHuman = false;
  villager.isHuman = true;
  const loopRes = submitAdvancedHumanNightAction(session, { targetId: thief.id });
  assert.equal(loopRes.ok, false);

  // Steal Envious -> fresh EVIL Envious & clean Villager
  const envious = session.players[7];
  envious.enviousState = 'LOVING';
  envious.team = 'GOOD';
  envious.enviousNightsSpent = 3;
  executeThiefSteal(session, villager, envious);
  assert.equal(villager.role, 'ENVIOUS');
  assert.equal(villager.team, 'EVIL');
  assert.equal(villager.enviousState, 'ENVIOUS');
  assert.equal(villager.enviousNightsSpent, 0);
  assert.equal(envious.role, 'VILLAGER');
  assert.equal(envious.enviousState, null);

  // Basic offline mode duplicate submission guard
  const basic = createGameSession(user.id, 'Basic Tester', 6, 'NORMAL');
  const human = basic.players.find((p) => p.isHuman)!;
  human.role = 'PEMBUNUH';
  human.team = 'EVIL';
  basic.players.filter((p) => !p.isHuman).forEach((p, idx) => {
    const rest: AnyRoleId[] = ['DOKTOR', 'DETEKTIF', 'PERAMAL', 'JOKER', 'VILLAGER'];
    p.role = rest[idx] as typeof p.role;
    p.team = p.role === 'JOKER' ? 'NEUTRAL' : 'GOOD';
  });
  startNightPhase(basic);
  const target = basic.players.find((p) => !p.isHuman)!;
  assert.equal(submitHumanNightAction(basic, { targetId: target.id }).ok, true);
  assert.equal(submitHumanNightAction(basic, { targetId: target.id }).ok, false);
});
