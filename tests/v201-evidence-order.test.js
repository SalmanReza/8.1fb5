import test from 'node:test';
import assert from 'node:assert/strict';
import { SUNNI_EVIDENCE, JAFARI_EVIDENCE, evidenceFor } from '../src/prayer-evidence.js';

// Section 2 of the v2.0.1 brief: Qur’an → Hadith → other notes, never reversed.
test('evidence is always ordered Qur’an first, then hadith, for both languages and both evidence sets', () => {
  for (const [school, set] of [['hanafi', SUNNI_EVIDENCE], ['jafari', JAFARI_EVIDENCE]]) {
    for (const key of Object.keys(set)) for (const lang of ['en', 'bn']) {
      const kinds = evidenceFor(key, school, lang).items.map(item => item.kind);
      const firstHadith = kinds.indexOf('hadith');
      if (firstHadith >= 0) assert.ok(!kinds.slice(firstHadith).includes('quran'), `${school}/${key}/${lang}: a verse after a hadith`);
    }
  }
});

test('when any Qur’an reference exists for an event it is the first block shown', () => {
  let withVerse = 0;
  for (const [school, set] of [['hanafi', SUNNI_EVIDENCE], ['jafari', JAFARI_EVIDENCE]]) {
    for (const [key, items] of Object.entries(set)) {
      if (!items.some(item => item.kind === 'quran')) continue;
      withVerse++;
      assert.equal(evidenceFor(key, school, 'en').items[0].kind, 'quran', `${school}/${key}`);
      assert.equal(evidenceFor(key, school, 'bn').items[0].kind, 'quran', `${school}/${key} (bn)`);
    }
  }
  assert.ok(withVerse >= 20);
});

test('events with no direct Qur’anic verse open with an authentic hadith', () => {
  for (const key of ['ishraq', 'duha', 'awwabin', 'tarawih', 'eid_prayer', 'witr', 'rawatib', 'tahiyyatul_masjid', 'istikhara', 'tawbah', 'wudu_prayer', 'kusuf', 'khusuf', 'istisqa', 'janazah', 'nafl_mutlaq']) {
    const item = evidenceFor(key, 'hanafi', 'en').items[0];
    assert.equal(item.kind, 'hadith', key);
    assert.ok(item.text.length > 10 && item.ref.length > 4, key);
  }
});

test('events with a direct Qur’anic verse keep the verse first', () => {
  for (const key of ['fajr', 'dhuhr', 'jumuah', 'asr', 'maghrib', 'isha', 'qiyam', 'tahajjud']) {
    assert.equal(evidenceFor(key, 'hanafi', 'en').items[0].kind, 'quran', key);
  }
});
