import { queueStep, shuffledOrder } from './src/order.ts';
// node --experimental-strip-types --test discovery.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { zipSync, strToU8 } from 'fflate';
import { recommend, readHistory, workKey, artistKey, similarTracks, buildCuratedMixes, buildClassicalSubMixes, CLASSICAL_SUBS, matchesMood } from './src/discovery.ts';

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
  const classicalMix = mixes.find(m => m.id === 'classical-piano');
  assert.ok(classicalMix, 'includes dedicated classical piano mix');
  assert.ok(classicalMix.tracks.length >= 28, 'classical mix offers a generous 30+ track concert queue instead of 14');
  for (const m of mixes) {
    assert.ok(m.tracks.length >= 6);
    assert.equal(m.covers.length, 4, `curated mix ${m.id} has 4 covers for 2x2 mosaic`);
    assert.equal(new Set(m.covers.map(c => c.cover)).size, m.covers.length, 'curated mix covers are distinct');
  }
});

test('classical piano catalog has 100+ verified tracks, 4 rich sub-mixes, and deep rotation', () => {
  const classical = pool.filter(t => t.category === 'classical');
  assert.ok(classical.length >= 100, `expected >= 100 classical tracks, got ${classical.length}`);
  assert.equal(new Set(pool.map(t => t.id)).size, pool.length, 'no duplicate track IDs across taste.json');
  assert.ok(new Set(classical.map(t => t.cover)).size >= 40, 'classical catalog spans 40+ distinct album covers');

  const validSubs = new Set(CLASSICAL_SUBS.map(s => s.id));
  for (const t of classical) {
    assert.match(t.id, /^[a-zA-Z0-9]{22}$/, `valid Spotify track ID for ${t.title}`);
    assert.match(t.cover, /^[0-9a-f]{24}$/, `valid 24-hex cover hash for ${t.title}`);
    assert.match(t.len, /^\d+:\d{2}$/, `valid m:ss length for ${t.title}`);
    assert.ok(t.alt && t.alt.length > 0, `Korean alt title present for ${t.title}`);
    assert.ok(validSubs.has(t.sub), `valid classical sub-mood for ${t.title}`);
  }

  for (const sub of CLASSICAL_SUBS) {
    const batch = recommend(classical, library, null, 'mix', [], [], 77, 20, 'classical', sub.id);
    assert.equal(batch.length, 20, `sub-mood ${sub.id} returns 20 tracks`);
    assert.ok(batch.every(t => t.sub === sub.id), `all tracks match sub-mood ${sub.id}`);
  }

  const subMixes = buildClassicalSubMixes(pool, library, library, 55);
  assert.equal(subMixes.length, 4, 'builds 4 dedicated classical sub-theme mixes');
  for (const m of subMixes) {
    assert.ok(m.tracks.length >= 24, `classical sub-mix ${m.id} has >= 24 tracks`);
    assert.equal(m.covers.length, 4, `classical sub-mix ${m.id} has 4 distinct mosaic covers`);
  }

  // Deep rotation across 6 refreshes should explore 100+ unique classical tracks
  const visited = new Set();
  let recent = [];
  for (let spin = 0; spin < 6; spin++) {
    const batch = recommend(classical, library, null, 'mix', [], recent, 100 + spin, 21, 'classical');
    for (const t of batch) visited.add(t.id);
    recent = [...new Set([...batch.map(t => t.id), ...recent])].slice(0, 120);
  }
  assert.ok(visited.size >= 100, `6 classical refreshes should surface >= 100 unique tracks, got ${visited.size}`);

  // Similar tracks for Moonlight Sonata 3rd mvt (storm) should prioritize storm tracks
  const moonlight3 = classical.find(t => t.id === '2OQzVmgl8WoNEYDdOLSEOf');
  const sim = similarTracks(moonlight3, pool, library, 10);
  assert.ok(sim.filter(t => t.sub === 'storm').length >= 7, 'similarTracks matches classical sub-vibe');
});


test('standard Spotify ZIP uses only music and saved tracks, including aliases and reissues', async () => {
  const data = obj => strToU8(JSON.stringify(obj));
  const zip = zipSync({
    'Spotify/StreamingHistory_music_0.json': data([{artistName:'노을',trackName:'Test',msPlayed:95000}]),
    'Spotify/StreamingHistory_music_1.json': data([{artistName:'Noel',trackName:'Again',msPlayed:2000}]),
    'Spotify/YourLibrary.json': data({tracks:[{artist:'Singer',track:'Saved',uri:'spotify:track:'+'z'.repeat(22)}]}),
    'Spotify/StreamingHistory_podcast_0.json': strToU8('ignored'),
    'Spotify/Userdata.json': strToU8('ignored'),
  });
  const profile = await readHistory(new File([zip], 'Spotify.zip'));
  assert.deepEqual([profile.unique,profile.plays,profile.saved], [2,1,1]);
  assert.ok(profile.artists.noel > 0);
  const track = (id,artist,title) => ({id,artists:[artist],title});
  const items = [track('a','Noel','Test - 2023 Remaster'),track('b','Singer','Saved'),
    track('c','Noel','Again'),track('d','C','Dismissed'),track('e','C','Dismissed (Live)'),
    track('f','C','Fresh'),track('g','C','Fresh - Album Version'),track('z'.repeat(22),'X','Y')];
  assert.deepEqual(recommend(items,[],profile,'mix',['d'],[],1,20).map(t=>t.id), ['f']);
});

test('more than 500 distinct recommendations without recycling earlier pages', () => {
  const seen = [], works = new Set();
  for (let page = 0; page < 32; page++) {
    const next = recommend(pool,library,null,'mix',[],seen,10+page,16);
    assert.equal(next.length,16);
    for (const t of next) {
      assert.ok(!seen.includes(t.id));
      seen.push(t.id);
      const key = workKey(t.artists[0],t.title);
      assert.ok(!works.has(key));
      works.add(key);
    }
  }
  assert.equal(works.size,512);
});

test('shuffle completes a full cycle, respects the preview and reverses correctly', () => {
  assert.equal(queueStep(1,[0],0), null);
  assert.equal(queueStep(6,[],0,-1),5);
  for (const n of [2, 5, 500, 1353]) {
    const order = shuffledOrder(n);
    const seen = new Set();
    let i = n - 1;
    for (let j = 0; j < n; j++) {
      seen.add(i);
      assert.equal(i,queueStep(n,order,n-1,j));
      const next = queueStep(n,order,i);
      assert.equal(queueStep(n,order,next,-1),i);
      i = next;
    }
    assert.equal(seen.size,n);
    assert.equal(i,n-1);
  }
});
