import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALL_BASIC_ROLES,
  AVATAR_CATALOG,
  BASE_ROLE_PROBABILITY,
  DAILY_DIAMOND_TASKS,
  DAILY_STAR_TASKS,
  DIAMOND_TASKS_BONUS_TICKETS,
  FREE_PLAN_RESET_MS,
  getNormalizedRoleProbabilities,
  getPlanBoxResetMs,
  LEGEND_BOX_CONFIG,
  STAR_PLAN_RESET_MS,
  THEME_CATALOG,
} from './economy.ts';

test('getNormalizedRoleProbabilities menjumlahkan tepat 100% dan naik apabila dinaik taraf', () => {
  const baseWeights = Object.fromEntries(
    ALL_BASIC_ROLES.map((r) => [r, { probability: BASE_ROLE_PROBABILITY }]),
  ) as Record<(typeof ALL_BASIC_ROLES)[number], { probability: number }>;

  const baseNormalized = getNormalizedRoleProbabilities(baseWeights);
  const baseTotal = Object.values(baseNormalized).reduce((s, v) => s + v, 0);
  assert.ok(Math.abs(baseTotal - 100) < 0.05, `Jumlah asas bukan 100%: ${baseTotal}`);

  const upgradedWeights = {
    ...baseWeights,
    PEMBUNUH: { probability: 40 },
  };
  const upgradedNormalized = getNormalizedRoleProbabilities(upgradedWeights);
  const upgradedTotal = Object.values(upgradedNormalized).reduce((s, v) => s + v, 0);
  assert.ok(Math.abs(upgradedTotal - 100) < 0.05, `Jumlah naik taraf bukan 100%: ${upgradedTotal}`);
  assert.ok(
    upgradedNormalized.PEMBUNUH > baseNormalized.PEMBUNUH,
    'Menaik taraf peranan mesti meningkatkan kebarangkalian sebenar',
  );
});

test('Peraturan Kotak Legenda tepat (200 DM, 50-100 Star, 5-20 DM, 2 kad, 20% tiket, 5% Legend+)', () => {
  assert.equal(LEGEND_BOX_CONFIG.diamondCost, 200);
  assert.equal(LEGEND_BOX_CONFIG.starMin, 50);
  assert.equal(LEGEND_BOX_CONFIG.starMax, 100);
  assert.equal(LEGEND_BOX_CONFIG.diamondMin, 5);
  assert.equal(LEGEND_BOX_CONFIG.diamondMax, 20);
  assert.equal(LEGEND_BOX_CONFIG.roleCardsCount, 2);
  assert.equal(LEGEND_BOX_CONFIG.adsTicketChancePercent, 20);
  assert.equal(LEGEND_BOX_CONFIG.legendAvatarChancePercent, 5);
});

test('Tempoh reset Pelan Star (1j/5j) vs Pelan Percuma (24j/24j) tepat', () => {
  assert.equal(getPlanBoxResetMs('FREE', 'RARE'), FREE_PLAN_RESET_MS.rareBox);
  assert.equal(getPlanBoxResetMs('FREE', 'GOOD'), FREE_PLAN_RESET_MS.goodBox);
  assert.equal(getPlanBoxResetMs('FREE', 'RARE'), 24 * 60 * 60 * 1000);
  assert.equal(getPlanBoxResetMs('FREE', 'GOOD'), 24 * 60 * 60 * 1000);

  assert.equal(getPlanBoxResetMs('STAR', 'RARE'), STAR_PLAN_RESET_MS.rareBox);
  assert.equal(getPlanBoxResetMs('STAR', 'GOOD'), STAR_PLAN_RESET_MS.goodBox);
  assert.equal(getPlanBoxResetMs('STAR', 'RARE'), 1 * 60 * 60 * 1000);
  assert.equal(getPlanBoxResetMs('STAR', 'GOOD'), 5 * 60 * 60 * 1000);
});

test('Struktur Tugasan Harian, Avatar & Tema menepati spesifikasi', () => {
  assert.equal(DAILY_STAR_TASKS.length, 5);
  for (let i = 1; i < DAILY_STAR_TASKS.length; i += 1) {
    assert.ok(
      DAILY_STAR_TASKS[i].rewardStars > DAILY_STAR_TASKS[i - 1].rewardStars,
      'Ganjaran Tugasan Star mesti meningkat',
    );
  }

  assert.equal(DAILY_DIAMOND_TASKS.length, 3);
  for (const t of DAILY_DIAMOND_TASKS) {
    assert.equal(t.rewardDiamonds, 3);
  }
  assert.equal(DIAMOND_TASKS_BONUS_TICKETS, 1);

  for (const a of AVATAR_CATALOG) {
    if (a.obtainMethod === 'SHOP_DIAMOND') {
      assert.ok(
        a.diamondPrice > 0 && a.diamondPrice <= 100,
        `Harga Diamond avatar ${a.id} di luar had <= 100: ${a.diamondPrice}`,
      );
      assert.ok(a.rarity === 'GOOD' || a.rarity === 'RARE');
    }
    if (a.rarity === 'LEGEND' || a.rarity === 'MYTHIC') {
      assert.equal(a.obtainMethod, 'LEGEND_BOX');
    }
  }

  const freeThemes = THEME_CATALOG.filter((t) => !t.exclusivePlan);
  const starThemes = THEME_CATALOG.filter((t) => t.exclusivePlan === 'STAR');
  assert.equal(freeThemes.length, 3);
  assert.equal(starThemes.length, 3);
});
