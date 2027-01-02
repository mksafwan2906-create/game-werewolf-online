import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

// Use isolated temp directory for store/room tests so real user data is never mutated.
const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'werewolf-online-test-'));
process.env.WEREWOLF_DATA_DIR = TMP_DIR;

const {
  normalizeOnlineGameMode,
  getOnlineAdvancedMinPlayers,
  getOnlineMaxAllowedHumans,
} = await import('../src/shared/onlineTypes.ts');
const {
  assignOnlineRolesWeighted,
  buildOnlineRolePool,
  buildVoicePermissionsForSeat,
  evaluateOnlineWinCondition,
  getOnlineNightSequence,
  processOnlineDeathQueue,
} = await import('./onlineRoleLogic.ts');
const {
  createUser,
  findUserById,
  recordOnlineGameOutcome,
  selectFreePlan,
} = await import('./store.ts');
const {
  __onlineTestInternals,
  buildRoomSnapshotForUser,
  createOnlineRoomForUser,
  joinOnlineRoomById,
} = await import('./onlineManager.ts');

function makeUser(suffix: string) {
  return createUser(
    `Player ${suffix}`,
    `player_${suffix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    'StrongPassword!123',
  );
}

test('normalizeOnlineGameMode eliminates CRAZY and coerces legacy values to BASIC', () => {
  assert.equal(normalizeOnlineGameMode('CRAZY'), 'BASIC');
  assert.equal(normalizeOnlineGameMode('NORMAL'), 'BASIC');
  assert.equal(normalizeOnlineGameMode(undefined), 'BASIC');
  assert.equal(normalizeOnlineGameMode('ADVANCED'), 'ADVANCED');
});

test('role pool formula enforces Basic (6..12) and Advanced (7 + N .. 20) with Villagers fill', () => {
  const basic6 = buildOnlineRolePool(6, 'BASIC', []);
  assert.equal(basic6.length, 6);
  assert.equal(basic6.filter((r) => r === 'PEMBUNUH').length, 1);

  assert.equal(getOnlineAdvancedMinPlayers(['GUARDIAN', 'DEVIL']), 9);
  assert.throws(() => buildOnlineRolePool(8, 'ADVANCED', ['GUARDIAN', 'DEVIL']));

  const adv10 = buildOnlineRolePool(10, 'ADVANCED', ['GUARDIAN', 'DEVIL', 'GUARDIAN']);
  assert.equal(adv10.length, 10);
  assert.equal(adv10.filter((r) => r === 'GUARDIAN').length, 1);
  assert.equal(adv10.filter((r) => r === 'DEVIL').length, 1);
  // 6 Basic (1 Villager) + 2 Advanced (Guardian, Devil) + 2 filler Villagers = 3 Villagers total
  assert.equal(adv10.filter((r) => r === 'VILLAGER').length, 3);

  assert.equal(getOnlineMaxAllowedHumans('HUMANS_AND_BOTS', 'ADVANCED', 20), 16);
});

test('exact night order matches Basic and Advanced specifications', () => {
  assert.deepEqual(getOnlineNightSequence('BASIC', [], 1, false), [
    'PEMBUNUH',
    'DOKTOR',
    'DETEKTIF',
    'PERAMAL',
  ]);
  const allAdv = ['GUARDIAN', 'DEVIL', 'COPIER', 'THIEF', 'JUDGE', 'ENVIOUS'] as const;
  assert.deepEqual(getOnlineNightSequence('ADVANCED', [...allAdv], 1, false), [
    'THIEF',
    'GUARDIAN',
    'DEVIL',
    'PEMBUNUH',
    'DOKTOR',
    'DETEKTIF',
    'PERAMAL',
    'ENVIOUS',
    'COPIER',
  ]);
  // Night 2 skips Thief and Copier
  assert.deepEqual(getOnlineNightSequence('ADVANCED', [...allAdv], 2, true), [
    'GUARDIAN',
    'DEVIL',
    'PEMBUNUH',
    'DOKTOR',
    'DETEKTIF',
    'PERAMAL',
    'ENVIOUS',
  ]);
});

test('exact victory conditions enforce 2&4 and 1&3 ONLY, Copier block, and Envious state', () => {
  // 2 Evil & 4 alive -> Evil wins
  assert.equal(
    evaluateOnlineWinCondition(
      [
        { id: '1', role: 'PEMBUNUH', alive: true },
        { id: '2', role: 'DEVIL', alive: true },
        { id: '3', role: 'VILLAGER', alive: true },
        { id: '4', role: 'DOKTOR', alive: true },
      ],
      'ADVANCED',
    )?.winner,
    'EVIL',
  );

  // 1 Evil & 3 alive -> Evil wins
  assert.equal(
    evaluateOnlineWinCondition(
      [
        { id: '1', role: 'PEMBUNUH', alive: true },
        { id: '2', role: 'VILLAGER', alive: true },
        { id: '3', role: 'COPIER', alive: true },
      ],
      'ADVANCED',
    )?.winner,
    'EVIL',
  );

  // 1 Evil & 2 alive -> NOT Evil win under exact thresholds
  assert.equal(
    evaluateOnlineWinCondition(
      [
        { id: '1', role: 'PEMBUNUH', alive: true },
        { id: '2', role: 'VILLAGER', alive: true },
      ],
      'ADVANCED',
    ),
    null,
  );

  // 3 Evil & 5 alive -> NOT Evil win (no >= 3 invented threshold)
  assert.equal(
    evaluateOnlineWinCondition(
      [
        { id: '1', role: 'PEMBUNUH', alive: true },
        { id: '2', role: 'DEVIL', alive: true },
        { id: '3', role: 'ENVIOUS', alive: true, enviousState: 'ENVIOUS' },
        { id: '4', role: 'VILLAGER', alive: true },
        { id: '5', role: 'DOKTOR', alive: true },
      ],
      'ADVANCED',
    ),
    null,
  );

  // 0 Evil but Copier alive -> Good CANNOT win in Advanced Mode
  assert.equal(
    evaluateOnlineWinCondition(
      [
        { id: '1', role: 'COPIER', alive: true },
        { id: '2', role: 'VILLAGER', alive: true },
      ],
      'ADVANCED',
    ),
    null,
  );

  // 0 Evil & 0 Copier & Joker alive -> Good wins
  assert.equal(
    evaluateOnlineWinCondition(
      [
        { id: '1', role: 'JOKER', alive: true },
        { id: '2', role: 'VILLAGER', alive: true },
      ],
      'ADVANCED',
    )?.winner,
    'GOOD',
  );

  // Envious in LOVING state does NOT count as Evil
  assert.equal(
    evaluateOnlineWinCondition(
      [
        { id: '1', role: 'ENVIOUS', alive: true, enviousState: 'LOVING' },
        { id: '2', role: 'VILLAGER', alive: true },
      ],
      'ADVANCED',
    )?.winner,
    'GOOD',
  );
});

test('death queue handles Guardian clear, Devil direct-killer exception, Copier link, and Envious reset', () => {
  const seats = [
    { id: 'g', role: 'GUARDIAN' as const, alive: true, eliminatedAtRound: null, eliminatedReason: null, enviousState: null, enviousNightsSpent: 0, enviousLovedPlayerId: null, enviousBanner: null },
    { id: 'd', role: 'DEVIL' as const, alive: true, eliminatedAtRound: null, eliminatedReason: null, enviousState: null, enviousNightsSpent: 0, enviousLovedPlayerId: null, enviousBanner: null },
    { id: 'b', role: 'DETEKTIF' as const, alive: true, eliminatedAtRound: null, eliminatedReason: null, enviousState: null, enviousNightsSpent: 0, enviousLovedPlayerId: null, enviousBanner: null },
    { id: 'c', role: 'COPIER' as const, alive: true, eliminatedAtRound: null, eliminatedReason: null, enviousState: null, enviousNightsSpent: 0, enviousLovedPlayerId: null, enviousBanner: null },
    { id: 'e', role: 'ENVIOUS' as const, alive: true, eliminatedAtRound: null, eliminatedReason: null, enviousState: 'LOVING' as const, enviousNightsSpent: 3, enviousLovedPlayerId: 'g', enviousBanner: null },
  ];
  const state = {
    guardianCurrentProtectedId: 'b',
    guardianBrokenByDevilThisNight: false,
    devilBondTargetId: 'b',
    copierTargetId: 'g',
    enviousResetTonightIds: [] as string[],
  };

  // Killing Guardian clears protection, kills Copier, and resets Envious
  const r1 = processOnlineDeathQueue(
    seats,
    state,
    { victimId: 'g', reasonMs: 'Test', reasonEn: 'Test' },
    1,
  );
  assert.equal(r1.guardianCleared, true);
  assert.equal(state.guardianCurrentProtectedId, null);
  assert.equal(seats.find((s) => s.id === 'c')?.alive, false);
  assert.equal(seats.find((s) => s.id === 'e')?.enviousState, 'ENVIOUS');
  assert.equal(seats.find((s) => s.id === 'e')?.enviousNightsSpent, 0);

  // Direct killer (b) kills Devil (d) -> bond victim (b) SURVIVES
  const r2 = processOnlineDeathQueue(
    seats,
    state,
    { victimId: 'd', reasonMs: 'Shot', reasonEn: 'Shot', directKillerId: 'b' },
    2,
  );
  assert.equal(r2.devilBondSkippedDirectKiller, true);
  assert.equal(seats.find((s) => s.id === 'b')?.alive, true);
});

test('ownership-weighted role assignment strongly favors owners without guaranteeing', () => {
  const pool = buildOnlineRolePool(8, 'ADVANCED', ['GUARDIAN']);
  const candidates = [
    { id: 'owner', isHuman: true, ownedAdvancedRoles: new Set(['GUARDIAN' as const]) },
    { id: 'p2', isHuman: true, ownedAdvancedRoles: new Set<never>() },
    { id: 'p3', isHuman: true, ownedAdvancedRoles: new Set<never>() },
    { id: 'p4', isHuman: true, ownedAdvancedRoles: new Set<never>() },
    { id: 'p5', isHuman: true, ownedAdvancedRoles: new Set<never>() },
    { id: 'p6', isHuman: true, ownedAdvancedRoles: new Set<never>() },
    { id: 'p7', isHuman: true, ownedAdvancedRoles: new Set<never>() },
    { id: 'p8', isHuman: true, ownedAdvancedRoles: new Set<never>() },
  ];
  let ownerWins = 0;
  let nonOwnerWins = 0;
  const trials = 400;
  for (let i = 0; i < trials; i++) {
    const map = assignOnlineRolesWeighted(candidates, pool);
    if (map.get('owner') === 'GUARDIAN') ownerWins += 1;
    else nonOwnerWins += 1;
  }
  assert.ok(ownerWins > nonOwnerWins * 0.5, `Expected owner to win significantly often, got ${ownerWins}/${trials}`);
  assert.ok(ownerWins < trials, 'Ownership must never guarantee 100% assignment');
  assert.ok(nonOwnerWins > 0, 'Non-owners must remain eligible');
});

test('voice permissions strictly isolate Living and Dead audiences', () => {
  const seats = [
    { id: 'a1', isHuman: true, alive: true, voiceJoined: true },
    { id: 'a2', isHuman: true, alive: true, voiceJoined: true },
    { id: 'd1', isHuman: true, alive: false, voiceJoined: true },
    { id: 'd2', isHuman: true, alive: false, voiceJoined: true },
  ];
  const alivePerms = buildVoicePermissionsForSeat(seats[0], seats, true);
  assert.deepEqual(alivePerms.sendToSeatIds, ['a2']);
  assert.deepEqual(alivePerms.receiveFromSeatIds, ['a2']);
  assert.equal(alivePerms.canListenDead, false);

  const deadPerms = buildVoicePermissionsForSeat(seats[2], seats, true);
  assert.deepEqual(deadPerms.sendToSeatIds, ['d2']); // Dead talks to Dead ONLY
  assert.ok(deadPerms.receiveFromSeatIds.includes('d2'));
  assert.ok(deadPerms.receiveFromSeatIds.includes('a1')); // Dead listens receive-only to Living
  assert.equal(deadPerms.canSpeakLiving, false);
});

test('chat isolation, creator ownership validation, and Free Plan Advanced rewards work end-to-end', () => {
  __onlineTestInternals.resetAll();

  const creator = makeUser('creator');
  const joiner = makeUser('joiner');
  // Manually give creator ENVIOUS unlock directly in temp store (locked by default)
  const storedCreator = findUserById(creator.id)!;
  storedCreator.advancedRoleCharacters.ENVIOUS.unlocked = true;
  if (storedCreator.plan !== 'FREE') {
    selectFreePlan(creator.id);
  }

  // Non-owner cannot create Advanced room with ENVIOUS
  const denied = createOnlineRoomForUser(joiner.id, {
    roomType: 'HUMANS_AND_BOTS',
    gameMode: 'ADVANCED',
    maxPlayers: 8,
    selectedAdvancedRoles: ['ENVIOUS'],
  });
  assert.equal(denied.ok, false);
  if (!denied.ok) assert.equal(denied.status, 403);

  // Owner CAN create Advanced room with ENVIOUS
  const created = createOnlineRoomForUser(creator.id, {
    roomType: 'HUMANS_AND_BOTS',
    gameMode: 'ADVANCED',
    maxPlayers: 8,
    selectedAdvancedRoles: ['ENVIOUS'],
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;

  // Non-owner CAN join without owning ENVIOUS and never gains permanent ownership
  const joined = joinOnlineRoomById(joiner.id, created.snapshot.roomId);
  assert.equal(joined.ok, true);
  assert.equal(findUserById(joiner.id)!.advancedRoleCharacters.ENVIOUS.unlocked, false);

  // Start match & test dual-channel chat isolation
  const started = __onlineTestInternals.forceStartMatch(created.snapshot.roomId);
  assert.equal(started.ok, true);
  const room = __onlineTestInternals.getRoomById(created.snapshot.roomId)!;
  const creatorSeat = room.seats.find((s) => s.userId === creator.id)!;
  const joinerSeat = room.seats.find((s) => s.userId === joiner.id)!;

  creatorSeat.alive = true;
  joinerSeat.alive = false;

  __onlineTestInternals.sendChat(room.roomId, creator.id, 'ALIVE', 'Living secret plan');
  __onlineTestInternals.sendChat(room.roomId, joiner.id, 'DEAD', 'Ghost secret message');
  // Dead player attempting to send to ALIVE must be blocked
  __onlineTestInternals.sendChat(room.roomId, joiner.id, 'ALIVE', 'Illegal dead leak');

  const creatorSnap = buildRoomSnapshotForUser(room, creator.id)!;
  const joinerSnap = buildRoomSnapshotForUser(room, joiner.id)!;

  assert.equal(creatorSnap.livingChatMessages.length, 1);
  assert.equal(creatorSnap.deadChatMessages.length, 0);
  assert.equal(joinerSnap.livingChatMessages.length, 1);
  assert.equal(joinerSnap.deadChatMessages.length, 1);
  assert.equal(joinerSnap.livingChatMessages[0].text, 'Living secret plan');
  assert.equal(joinerSnap.deadChatMessages[0].text, 'Ghost secret message');

  // Test Free Plan Advanced rewards (30/10 creator, 20/5 participant, deduplicated)
  const rCreator = recordOnlineGameOutcome(creator.id, {
    matchId: 'adv_m1',
    won: true,
    winningTeam: 'GOOD',
    gameMode: 'ADVANCED',
    isRoomCreator: true,
  });
  assert.equal(rCreator?.starsEarned, 30);
  assert.equal(rCreator?.diamondsEarned, 10);

  const dup = recordOnlineGameOutcome(creator.id, {
    matchId: 'adv_m1',
    won: true,
    winningTeam: 'GOOD',
    gameMode: 'ADVANCED',
    isRoomCreator: true,
  });
  assert.equal(dup?.duplicate, true);
  assert.equal(dup?.starsEarned, 0);
  assert.equal(dup?.diamondsEarned, 0);

  const rJoiner = recordOnlineGameOutcome(joiner.id, {
    matchId: 'adv_m1',
    won: true,
    winningTeam: 'GOOD',
    gameMode: 'ADVANCED',
    isRoomCreator: false,
  });
  assert.equal(rJoiner?.starsEarned, 20);
  assert.equal(rJoiner?.diamondsEarned, 5);

  // Basic mode win remains 10 Stars / 0 Diamonds
  const rBasic = recordOnlineGameOutcome(joiner.id, {
    matchId: 'basic_m1',
    won: true,
    winningTeam: 'GOOD',
    gameMode: 'BASIC',
    isRoomCreator: false,
  });
  assert.equal(rBasic?.starsEarned, 10);
  assert.equal(rBasic?.diamondsEarned, 0);

  // Clean up active room timers so the test runner exits immediately
  __onlineTestInternals.resetAll();
});
