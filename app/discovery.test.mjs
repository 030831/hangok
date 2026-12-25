// node --experimental-strip-types --test discovery.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { zipSync, strToU8 } from 'fflate';
import { recommend, readHistory, artistKey, similarTracks, buildCuratedMixes, matchesMood } from './src/discovery.ts';

const taste = JSON.parse(readFileSync(new URL('../data/taste.json', import.meta.url)));
const pool = taste.discover;
const forgotten = taste.forgotten ?? [];
const library = JSON.parse(readFileSync(new URL('../data/tracks.json', import.meta.url)));

test('history keeps heard IDs but short plays do not raise preference', async () => {
  const row = (id, ms) => ({ spotify_track_uri:'spotify:track:' + id.repeat(22),
    master_metadata_album_artist_name:id, ms_played:ms });
  const zip = zipSync({
    'history/Streaming_History_Audio_2025.json':strToU8(JSON.stringify([row('a',1000), row('b',0)])),
    'history/Streaming_History_Audio_2026.json':strToU8(JSON.stringify([row('c',160000)])),
    'Streaming_History_Video_2026.json':strToU8('ignored')
  });
  const profile = await readHistory(new File([zip], 'test.zip'));
  assert.equal(profile.plays, 1);
  assert.equal(profile.ids.length, 2);
  assert.equal(profile.artists.a, 0);
  assert.equal(profile.artists.c, 1);
  await assert.rejects(readHistory(new File([zipSync({})], 'empty.zip')));
});

test('new modes respect history, saved artists, duplicates and hidden tracks', () => {
  const history = { ids:[pool[0].id], artists:{nf:4}, plays:4 };
  const result = recommend([...pool,...pool], library, history,'artist',[pool[1].id],[],123,200);
  const known = new Set(['nf', ...library.flatMap(t => t.artists.map(artistKey))]);
  assert.ok(result.length > 10);
  assert.equal(new Set(result.map(t => t.id)).size,result.length);
  assert.ok(result.every(t => t.artists.every(a => !known.has(artistKey(a))) && t.id!==pool[1].id));
  assert.ok(!recommend(pool,[],history,'new',[],[],2,200).some(t => t.id===pool[0].id));
});

test('daily mixes cover several genres and rotate away from the last batch', () => {
  for (let day=1; day<=30; day++) {
    const mix = recommend(pool,library,null,'mix',[],[],day,16);
    assert.equal(mix.length,16);
    assert.ok(new Set(mix.map(t=>t.category)).size >= 4);
    assert.ok(new Set(mix.map(t=>t.artists[0])).size >= 12);
    const prev = mix.map(t=>t.id);
    const next = recommend(pool,library,null,'mix',[],prev,day+1,16);
    assert.ok(next.filter(t=>!prev.includes(t.id)).length>=10);
  }
});

test('mood filters, gems mode, similarTracks, and curated mixes produce diverse results', () => {
  for (const mood of ['classical', 'night', 'focus', 'energy', 'warm']) {
    const res = recommend(pool, library, null, 'mix', [], [], 42, 12, mood);
    assert.ok(res.length >= 8, `mood ${mood} should return at least 8 tracks`);
    assert.ok(res.every(t => matchesMood(t, mood)), `all tracks should match mood ${mood}`);
  }

  const syntheticForgotten = forgotten.length
    ? forgotten.map(t => ({ ...t, source: 'forgotten' }))
    : [0, 1, 2].map(n => ({
        ...pool[n],
        id: `SyntheticForgotten000${n}`,
        cover: `00000000000000000000000${n}`,
        artists: [`Forgotten Artist ${n}`],
        source: 'forgotten',
      }));
  const gems = recommend([...syntheticForgotten, ...pool], library, null, 'gems', [], [], 7, 16);
  const libIds = new Set(library.map(t => t.id));
  assert.equal(gems.length, 16);
  assert.ok(gems.every(t => !libIds.has(t.id)), 'gems mode excludes tracks already in library');
  assert.ok(gems.some(t => t.source === 'forgotten'), 'gems mode surfaces forgotten history gems');

  const sim = similarTracks(library[0], pool, library, 10);
  assert.equal(sim.length, 10);
  assert.ok(sim.every(t => t.id !== library[0].id));
  assert.ok(new Set(sim.map(t => t.cover)).size >= 7, 'similarTracks avoids duplicate album covers');

  const mixes = buildCuratedMixes(pool, forgotten, library, library, 99);
  assert.equal(mixes.length, 4);
  assert.ok(mixes.some(m => m.id === 'classical-piano'), 'includes dedicated classical piano mix');
  for (const m of mixes) {
    assert.ok(m.tracks.length >= 6);
    assert.equal(m.covers.length, 4, `curated mix ${m.id} has 4 covers for 2x2 mosaic`);
    assert.equal(new Set(m.covers.map(c => c.cover)).size, m.covers.length, 'curated mix covers are distinct');
  }
});
