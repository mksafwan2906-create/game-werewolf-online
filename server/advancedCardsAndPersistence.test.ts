import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, beforeEach } from 'node:test';
import {
  ALL_ADVANCED_ROLE_IDS,
  BASE_ROLE_PROBABILITY,
  GOOD_BOX_CONFIG,
  LEGEND_BOX_CONFIG,
  ROLE_LEVEL_PROBABILITY_CAP,
  ROLE_LEVEL_UPGRADE_REQUIREMENTS,
  getRoleProbabilityUpgradeStarCost,
} from '../src/shared/economy.ts';
import {
  activateStarPlanPrototype,
  authenticateUser,
  createSessionToken,
  createUser,
  evaluateAdvancedDropStep,
  getMissingAdvancedRolesForUser,
  getUnlockedAdvancedRoles,
  getUserByToken,
  openRewardBox,
  resetStoreCacheForTest,
  revokeSessionToken,
  toPublicProfile,
  upgradeRoleLevel,
  upgradeRoleProbability,
} from './store.ts';

let tempDir = '';
const originalDataDir = process.env.WEREWOLF_DATA_DIR;
const originalStarCode = process.env.STAR_PLAN_PROTOTYPE_CODE;

beforeEach(() => {
  if (tempDir && fs.existsSync(tempDir)) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'werewolf-adv-test-'));
  process.env.WEREWOLF_DATA_DIR = tempDir;
  process.env.STAR_PLAN_PROTOTYPE_CODE = 'TEST-STAR-2027';
  resetStoreCacheForTest();
});

after(() => {
  if (originalDataDir === undefined) {
    delete process.env.WEREWOLF_DATA_DIR;
  } else {
    process.env.WEREWOLF_DATA_DIR = originalDataDir;
  }
  if (originalStarCode === undefined) {
    delete process.env.STAR_PLAN_PROTOTYPE_CODE;
  } else {
    process.env.STAR_PLAN_PROTOTYPE_CODE = originalStarCode;
  }
  resetStoreCacheForTest();
  if (tempDir && fs.existsSync(tempDir)) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

function writeRawStore(obj: unknown): void {
  const filePath = path.join(tempDir, 'werewolf-store.json');
  fs.writeFileSync(filePath, JSON.stringify(obj, null, 2), 'utf-8');
  resetStoreCacheForTest();
}

function readRawStore(): { version: number; users: Array<Record<string, unknown>> } {
  const filePath = path.join(tempDir, 'werewolf-store.json');
  return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as {
    version: number;
    users: Array<Record<string, unknown>>;
  };
}

test('New account gets Guardian free (1 card) and all other 5 Advanced Roles locked', () => {
  const user = createUser('Kereta Pemain', 'kereta', 'Rahsia123!');
  const pub = toPublicProfile(user);

  assert.equal(pub.advancedRoleCharacters.GUARDIAN.unlocked, true);
  assert.equal(pub.advancedRoleCharacters.GUARDIAN.cards, 1);
  assert.equal(pub.advancedRoleCharacters.GUARDIAN.level, 1);
  assert.equal(pub.advancedRoleCharacters.GUARDIAN.probability, BASE_ROLE_PROBABILITY);

  for (const lockedId of ['DEVIL', 'COPIER', 'THIEF', 'JUDGE', 'ENVIOUS'] as const) {
    assert.equal(pub.advancedRoleCharacters[lockedId].unlocked, false, `${lockedId} must be locked`);
    assert.equal(pub.advancedRoleCharacters[lockedId].cards, 0, `${lockedId} must have 0 cards`);
  }

  assert.deepEqual(pub.unlockedAdvancedRoles, ['GUARDIAN']);
  assert.deepEqual(getUnlockedAdvancedRoles(user), ['GUARDIAN']);
  assert.deepEqual(getMissingAdvancedRolesForUser(user, ['GUARDIAN']), []);
  assert.deepEqual(
    getMissingAdvancedRolesForUser(user, ['GUARDIAN', 'DEVIL', 'ENVIOUS']),
    ['DEVIL', 'ENVIOUS'],
  );

  assert.equal(pub.goodBoxAdvCounter, 0);
  assert.equal(pub.legendsBoxAdvCounter, 0);
  assert.equal(pub.dailyClaims.goodBoxAdvCounter, 0);
  assert.equal(pub.dailyClaims.goodBoxAdvGuaranteeEvery, 10);
  assert.equal(pub.dailyClaims.legendsBoxAdvCounter, 0);
  assert.equal(pub.dailyClaims.legendsBoxAdvGuaranteeEvery, 5);
});

test('Locked Advanced Roles cannot be upgraded (probability or level)', () => {
  const user = createUser('Pemain Kunci', 'kunci', 'Rahsia123!');

  const probRes = upgradeRoleProbability(user.id, 'DEVIL', 'prob-locked-1');
  assert.equal(probRes.ok, false);
  if (!probRes.ok) {
    assert.equal(probRes.status, 403);
    assert.match(probRes.error, /belum dimiliki/i);
  }

  const lvlRes = upgradeRoleLevel(user.id, 'ENVIOUS', 'lvl-locked-1');
  assert.equal(lvlRes.ok, false);
  if (!lvlRes.ok) {
    assert.equal(lvlRes.status, 403);
    assert.match(lvlRes.error, /belum dimiliki/i);
  }
});

test('Free Guardian and unlocked Advanced Roles upgrade with identical Basic Role rules up to L3 / 50%', () => {
  const user = createUser('Upgrader', 'upgrader', 'Rahsia123!');
  // Seed enough resources on disk for Guardian upgrades
  const raw = readRawStore();
  const u = raw.users[0] as Record<string, unknown>;
  const adv = u.advancedRoleCharacters as Record<string, { unlocked: boolean; level: number; cards: number; probability: number }>;
  adv.GUARDIAN.cards = 5; // 2 for L1->2, 3 for L2->3
  u.stars = 5000;
  u.diamonds = 100;
  u.earnedDiamonds = 100;
  writeRawStore(raw);

  // Level 1 -> Level 2 costs exactly 2 cards + 10 diamonds
  const lvl2 = upgradeRoleLevel(user.id, 'GUARDIAN', 'g-lvl-2');
  assert.equal(lvl2.ok, true);
  if (lvl2.ok) {
    assert.equal(lvl2.newLevel, 2);
    assert.equal(lvl2.user.advancedRoleCharacters.GUARDIAN.cards, 3);
    assert.equal(lvl2.user.diamonds, 90);
  }
  assert.equal(ROLE_LEVEL_UPGRADE_REQUIREMENTS[1].cardsRequired, 2);
  assert.equal(ROLE_LEVEL_UPGRADE_REQUIREMENTS[1].diamondsRequired, 10);

  // Level 2 -> Level 3 costs exactly 3 cards + 20 diamonds
  const lvl3 = upgradeRoleLevel(user.id, 'GUARDIAN', 'g-lvl-3');
  assert.equal(lvl3.ok, true);
  if (lvl3.ok) {
    assert.equal(lvl3.newLevel, 3);
    assert.equal(lvl3.user.advancedRoleCharacters.GUARDIAN.cards, 0);
    assert.equal(lvl3.user.diamonds, 70);
  }
  assert.equal(ROLE_LEVEL_UPGRADE_REQUIREMENTS[2].cardsRequired, 3);
  assert.equal(ROLE_LEVEL_UPGRADE_REQUIREMENTS[2].diamondsRequired, 20);

  // Probability upgrades up to exact 50% cap
  let safety = 0;
  let currentProb = BASE_ROLE_PROBABILITY;
  while (currentProb < ROLE_LEVEL_PROBABILITY_CAP[3] && safety < 25) {
    const expectedCost = getRoleProbabilityUpgradeStarCost(currentProb, 3);
    assert.notEqual(expectedCost, null);
    const step = upgradeRoleProbability(user.id, 'GUARDIAN', `g-prob-${safety}`);
    assert.equal(step.ok, true);
    if (step.ok) currentProb = step.newProbability;
    safety += 1;
  }
  assert.equal(currentProb, 50);

  // Cannot exceed 50%
  const overCap = upgradeRoleProbability(user.id, 'GUARDIAN', 'g-prob-over');
  assert.equal(overCap.ok, false);
});

test('Good Box (5% / guaranteed every 10) and Legends Box (10% / guaranteed every 5) independent drop rules', () => {
  // Verify exact constants
  assert.equal(GOOD_BOX_CONFIG.advancedRoleCardChancePercent, 5);
  assert.equal(GOOD_BOX_CONFIG.advancedRoleGuaranteeEvery, 10);
  assert.equal(LEGEND_BOX_CONFIG.advancedRoleCardChancePercent, 10);
  assert.equal(LEGEND_BOX_CONFIG.advancedRoleGuaranteeEvery, 5);

  // Good Box: random win on opening #3 (roll=2 < 5) must NOT reset counter!
  let goodCounter = 0;
  const g1 = evaluateAdvancedDropStep(goodCounter, 10, 5, 50, 1);
  assert.equal(g1.nextCounter, 1);
  assert.equal(g1.awardedRoleId, null);
  assert.equal(g1.isGuaranteed, false);

  const gWinEarly = evaluateAdvancedDropStep(2, 10, 5, 4, 2); // opening #3 hits 5%
  assert.equal(gWinEarly.nextCounter, 3, 'Early random win MUST NOT reset Good Box guarantee counter');
  assert.equal(gWinEarly.awardedRoleId, ALL_ADVANCED_ROLE_IDS[2]);
  assert.equal(gWinEarly.isGuaranteed, false);

  // Roll=5 is a miss for 5% chance
  const gMissAt5 = evaluateAdvancedDropStep(3, 10, 5, 5, 0);
  assert.equal(gMissAt5.awardedRoleId, null);
  assert.equal(gMissAt5.nextCounter, 4);

  // Opening #10 (currentCounter=9): guaranteed even when roll=99, resets to 0, yields max 1 card
  const gGuarantee = evaluateAdvancedDropStep(9, 10, 5, 99, 5);
  assert.equal(gGuarantee.nextCounter, 0);
  assert.equal(gGuarantee.awardedRoleId, ALL_ADVANCED_ROLE_IDS[5]);
  assert.equal(gGuarantee.isGuaranteed, true);

  // Legends Box: random win on opening #2 (roll=9 < 10) must NOT reset counter!
  const lWinEarly = evaluateAdvancedDropStep(1, 5, 10, 9, 4);
  assert.equal(lWinEarly.nextCounter, 2, 'Early random win MUST NOT reset Legends Box guarantee counter');
  assert.equal(lWinEarly.awardedRoleId, ALL_ADVANCED_ROLE_IDS[4]);
  assert.equal(lWinEarly.isGuaranteed, false);

  // Roll=10 is a miss for 10% chance
  const lMissAt10 = evaluateAdvancedDropStep(2, 5, 10, 10, 0);
  assert.equal(lMissAt10.awardedRoleId, null);
  assert.equal(lMissAt10.nextCounter, 3);

  // Opening #5 (currentCounter=4): guaranteed even when roll=99, resets to 0
  const lGuarantee = evaluateAdvancedDropStep(4, 5, 10, 99, 3);
  assert.equal(lGuarantee.nextCounter, 0);
  assert.equal(lGuarantee.awardedRoleId, ALL_ADVANCED_ROLE_IDS[3]);
  assert.equal(lGuarantee.isGuaranteed, true);
});

test('End-to-end openRewardBox keeps Good & Legends counters strictly separate, ignores failed opens, and awards max 1 card', () => {
  const user = createUser('Box Runner', 'boxrunner', 'Rahsia123!');

  // Failed Legends Box opening (not enough diamonds) must NOT increment counters
  const failLegend = openRewardBox(user.id, 'LEGENDS', 'DIAMOND', 'fail-leg-1');
  assert.equal(failLegend.ok, false);
  const afterFail = toPublicProfile(authenticateUser('boxrunner', 'Rahsia123!')!);
  assert.equal(afterFail.legendsBoxAdvCounter, 0);
  assert.equal(afterFail.goodBoxAdvCounter, 0);

  // Give plenty of diamonds so we can open 10 Good Boxes and 5 Legends Boxes
  const raw = readRawStore();
  raw.users[0].diamonds = 10000;
  raw.users[0].earnedDiamonds = 10000;
  writeRawStore(raw);

  // Open 10 Good Boxes (first FREE, rest DIAMOND)
  let goodAwards = 0;
  let goodGuaranteedSeen = 0;
  for (let i = 0; i < 10; i += 1) {
    const method = i === 0 ? 'FREE' : 'DIAMOND';
    const res = openRewardBox(user.id, 'GOOD', method, `good-open-${i}`);
    assert.equal(res.ok, true);
    if (res.ok) {
      if (res.result.rewards.advancedRoleCard) {
        goodAwards += 1;
        if (res.result.rewards.advancedRoleCard.isGuaranteed) goodGuaranteedSeen += 1;
      }
      assert.equal(res.result.user.legendsBoxAdvCounter, 0, 'Legends counter must stay 0 during Good opens');
    }
  }
  assert.equal(goodGuaranteedSeen, 1, '10th Good Box opening must award exactly 1 guaranteed card');
  assert.ok(goodAwards >= 1);

  const afterGood = toPublicProfile(authenticateUser('boxrunner', 'Rahsia123!')!);
  assert.equal(afterGood.goodBoxAdvCounter, 0, 'Good counter resets to 0 after 10th opening');
  assert.equal(afterGood.legendsBoxAdvCounter, 0);

  // Open 5 Legends Boxes
  let legendsGuaranteedSeen = 0;
  for (let i = 0; i < 5; i += 1) {
    const res = openRewardBox(user.id, 'LEGENDS', 'DIAMOND', `leg-open-${i}`);
    assert.equal(res.ok, true);
    if (res.ok) {
      if (res.result.rewards.advancedRoleCard?.isGuaranteed) legendsGuaranteedSeen += 1;
      assert.equal(res.result.user.goodBoxAdvCounter, 0, 'Good counter must stay 0 during Legends opens');
    }
  }
  assert.equal(legendsGuaranteedSeen, 1, '5th Legends Box opening must award exactly 1 guaranteed card');
  const afterLeg = toPublicProfile(authenticateUser('boxrunner', 'Rahsia123!')!);
  assert.equal(afterLeg.legendsBoxAdvCounter, 0, 'Legends counter resets to 0 after 5th opening');

  // Verify counter persistence across server reload
  const raw2 = readRawStore();
  raw2.users[0].goodBoxAdvCounter = 7;
  raw2.users[0].legendsBoxAdvCounter = 3;
  writeRawStore(raw2);

  resetStoreCacheForTest();
  const reloaded = toPublicProfile(authenticateUser('BOXRUNNER', 'Rahsia123!')!);
  assert.equal(reloaded.goodBoxAdvCounter, 7);
  assert.equal(reloaded.legendsBoxAdvCounter, 3);
});

test('Star Plan unlocks all 6 Advanced Roles with 1 copy each without free duplicates or auto-upgrades', () => {
  const user = createUser('Star Buyer', 'starbuyer', 'Rahsia123!');

  // Give player an already-owned Devil with 2 cards from boxes before Star Plan
  const raw = readRawStore();
  const adv = raw.users[0].advancedRoleCharacters as Record<string, { unlocked: boolean; level: number; cards: number; probability: number }>;
  adv.DEVIL = { unlocked: true, level: 1, cards: 2, probability: 22 };
  writeRawStore(raw);

  const activation = activateStarPlanPrototype(user.id, 'TEST-STAR-2027');
  assert.equal(activation.ok, true);
  if (activation.ok) {
    const pub = toPublicProfile(activation.user);
    assert.equal(pub.plan, 'STAR');
    assert.equal(pub.unlockedAdvancedRoles.length, 6);

    // Guardian stayed at 1 card (no free duplicate)
    assert.equal(pub.advancedRoleCharacters.GUARDIAN.cards, 1);
    // Previously owned Devil stayed at 2 cards & probability 22 (not bumped or overwritten)
    assert.equal(pub.advancedRoleCharacters.DEVIL.cards, 2);
    assert.equal(pub.advancedRoleCharacters.DEVIL.probability, 22);
    // Newly unlocked 4 roles each received exactly 1 card, level 1, base probability
    for (const r of ['COPIER', 'THIEF', 'JUDGE', 'ENVIOUS'] as const) {
      assert.equal(pub.advancedRoleCharacters[r].unlocked, true);
      assert.equal(pub.advancedRoleCharacters[r].cards, 1);
      assert.equal(pub.advancedRoleCharacters[r].level, 1);
      assert.equal(pub.advancedRoleCharacters[r].probability, BASE_ROLE_PROBABILITY);
    }
  }
});

test('Account "kereta" persists across case-insensitive logins, logout, restart, and v4->v5 migration with backup', () => {
  // Simulate legacy v4 store with "kereta" account lacking advancedRoleCharacters & box counters
  writeRawStore({
    version: 4,
    users: [
      {
        id: 'stable-kereta-id',
        fullName: 'Kereta Legend',
        username: 'kereta',
        usernameLower: 'kereta',
        passwordHash: createUser('Temp', 'tempuser', 'TempPass123!').passwordHash,
        createdAt: '2026-12-01T00:00:00.000Z',
        plan: 'FREE',
        planSelected: true,
        stars: 321,
        diamonds: 45,
        earnedDiamonds: 45,
        adsTickets: 7,
        starterGiftGranted: true,
        starterGiftVersion: 1,
        roleCharacters: {
          PEMBUNUH: { level: 2, cards: 4, probability: 32 },
          DOKTOR: { level: 1, cards: 2, probability: 20 },
          DETEKTIF: { level: 1, cards: 1, probability: 16.5 },
          PERAMAL: { level: 1, cards: 1, probability: 16.5 },
          VILLAGER: { level: 1, cards: 1, probability: 16.5 },
          JOKER: { level: 1, cards: 1, probability: 16.5 },
        },
        unlockedAchievements: { night_hunter: '2026-12-10T00:00:00.000Z' },
        settings: { theme: 'obsidian-crimson', musicEnabled: true, musicVolume: 45, sfxEnabled: true, sfxVolume: 75, displayMode: 'full', language: 'ms' },
      },
    ],
    sessions: [],
  });

  // Trigger migration on load
  const loginLower = authenticateUser('kereta', 'TempPass123!');
  assert.ok(loginLower);
  assert.equal(loginLower.id, 'stable-kereta-id');

  // Verify pre-migration backup was created automatically
  const backupsDir = path.join(tempDir, 'backups');
  assert.equal(fs.existsSync(backupsDir), true);
  const backups = fs.readdirSync(backupsDir);
  assert.ok(backups.some((f) => f.includes('pre-v4')), `Expected pre-v4 backup, got: ${backups.join(', ')}`);

  // Verify migrated store bumped to v5 and kept all legacy data intact
  const migratedRaw = readRawStore();
  assert.equal(migratedRaw.version, 5);
  const pub = toPublicProfile(loginLower);
  assert.equal(pub.stars, 321);
  assert.equal(pub.diamonds, 45);
  assert.equal(pub.adsTickets, 7);
  assert.equal(pub.roleCharacters.PEMBUNUH.level, 2);
  assert.equal(pub.roleCharacters.PEMBUNUH.probability, 32);
  assert.equal(pub.settings.language, 'ms');
  assert.equal(pub.advancedRoleCharacters.GUARDIAN.unlocked, true);
  assert.equal(pub.advancedRoleCharacters.GUARDIAN.cards, 1);
  assert.equal(pub.advancedRoleCharacters.DEVIL.unlocked, false);
  assert.equal(pub.goodBoxAdvCounter, 0);
  assert.equal(pub.legendsBoxAdvCounter, 0);

  // Case-insensitive uniqueness: cannot register KERETA or Kereta
  assert.throws(() => createUser('Dup 1', 'KERETA', 'OtherPass123!'), /USERNAME_EXISTS/);
  assert.throws(() => createUser('Dup 2', 'Kereta', 'OtherPass123!'), /USERNAME_EXISTS/);

  // Create second isolated account
  const other = createUser('Second User', 'lori', 'LoriPass123!');
  assert.notEqual(other.id, loginLower.id);

  // Case-insensitive login + logout + restart reload
  const token = createSessionToken(loginLower.id);
  assert.equal(getUserByToken(token)?.id, 'stable-kereta-id');
  revokeSessionToken(token);
  assert.equal(getUserByToken(token), null);

  resetStoreCacheForTest();
  assert.equal(authenticateUser('KERETA', 'TempPass123!')?.id, 'stable-kereta-id');
  assert.equal(authenticateUser('Kereta', 'TempPass123!')?.id, 'stable-kereta-id');
  assert.equal(authenticateUser('kereta', 'WrongPassword'), null);
  assert.equal(authenticateUser('nonexistent_account', 'TempPass123!'), null);
});

test('Corrupt store file is backed up and never silently wiped', () => {
  const filePath = path.join(tempDir, 'werewolf-store.json');
  fs.writeFileSync(filePath, '{ not valid json', 'utf-8');
  resetStoreCacheForTest();

  assert.throws(() => authenticateUser('kereta', 'TempPass123!'), /disandarkan/i);
  const backupsDir = path.join(tempDir, 'backups');
  assert.equal(fs.existsSync(backupsDir), true);
  assert.ok(fs.readdirSync(backupsDir).some((f) => f.includes('corrupt')));
  // Original file must still be intact (not overwritten with empty users)
  assert.equal(fs.readFileSync(filePath, 'utf-8'), '{ not valid json');
});
