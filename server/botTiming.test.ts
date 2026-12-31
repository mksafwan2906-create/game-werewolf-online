import assert from 'node:assert/strict';
import test from 'node:test';
import { pickBotActionDelayMs, pickPureBotNightTurnMs } from './botTiming.ts';

test('pickBotActionDelayMs sentiasa kekal di bawah tempoh fasa dan menghasilkan variasi', () => {
  const phaseSec = 30;
  const maxMs = phaseSec * 1000;
  const seenDelays = new Set<number>();
  const seenProfiles = new Set<string>();

  for (let i = 0; i < 60; i += 1) {
    const res = pickBotActionDelayMs(phaseSec);
    assert.ok(res.delayMs >= 1200, `delayMs terlalu kecil: ${res.delayMs}`);
    assert.ok(res.delayMs < maxMs, `delayMs melebihi tempoh fasa: ${res.delayMs} >= ${maxMs}`);
    seenDelays.add(res.delayMs);
    seenProfiles.add(res.profile);
  }

  assert.ok(seenDelays.size > 15, 'Kelewatan bot mestilah rawak dan tidak seragam');
  assert.ok(seenProfiles.has('fast'), 'Perlu menghasilkan profil fast');
  assert.ok(seenProfiles.has('moderate'), 'Perlu menghasilkan profil moderate');
  assert.ok(seenProfiles.has('slow'), 'Perlu menghasilkan profil slow');
});

test('pickBotActionDelayMs menyokong rng deterministik bagi ketiga-tiga profil', () => {
  const fast = pickBotActionDelayMs(30, { rng: () => 0.1 });
  const moderate = pickBotActionDelayMs(30, { rng: () => 0.5 });
  const slow = pickBotActionDelayMs(30, { rng: () => 0.9 });

  assert.equal(fast.profile, 'fast');
  assert.equal(moderate.profile, 'moderate');
  assert.equal(slow.profile, 'slow');
  assert.ok(fast.delayMs < moderate.delayMs, 'fast mesti lebih pantas daripada moderate');
  assert.ok(moderate.delayMs < slow.delayMs, 'moderate mesti lebih pantas daripada slow');
});

test('pickPureBotNightTurnMs memberikan julat munasabah untuk peranan hidup dan mati', () => {
  for (let i = 0; i < 30; i += 1) {
    const deadMs = pickPureBotNightTurnMs(true);
    assert.ok(deadMs >= 900 && deadMs <= 2000, `deadMs di luar julat: ${deadMs}`);

    const aliveMs = pickPureBotNightTurnMs(false);
    assert.ok(aliveMs >= 1800 && aliveMs <= 11000, `aliveMs di luar julat: ${aliveMs}`);
  }
});
