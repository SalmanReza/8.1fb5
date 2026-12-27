import test from 'node:test';
import assert from 'node:assert/strict';
import { APP_VERSION } from '../src/branding.js';
import { calculatePrayerTimes } from '../src/prayer-engine.js';
import { activeProhibition, prohibitedIntervals } from '../src/forbidden-times.js';
import { preferredEvents } from '../src/preferred-reminders.js';
import { solarPeriod, periodText } from '../src/solar-period.js';
import { migrateRecord } from '../src/history-migrate.js';
import { mergeHistory } from '../src/backup.js';
import { tipCon, tipStar } from '../src/sky-tips.js';
import { SKY_NAMES } from '../src/sky-data/names-en-bn.js';
import { RC, rollingRing, handMarkup } from '../src/ring-clock.js';
import { palette, APP_THEMES, contrast } from '../src/plate-theme.js';

const t = offset => calculatePrayerTimes(new Date(2026,11,21+offset,12),23.9181,90.2507,360);
const day = t(0);
const h = 3600000;
test('6.0.1 · one morning boundary for the schedule, prohibition and preferred reminder',()=>{
  assert.equal(APP_VERSION,'8.1.0');
  const start = day.ishraqStart, end = day.zawalStart;
  assert.ok(start - day.sunrise > 21*60000 && start-day.sunrise < 25*60000);
  assert.equal(prohibitedIntervals(day)[0].end,start);
  assert.equal(activeProhibition(day,new Date(+start-1)).key,'sunrise');
  assert.equal(activeProhibition(day,start),null);
  const earlyEnd = new Date((+day.sunrise + +day.solarNoon)/2);
  const [event] = preferredEvents([{key:'duha',start,end,earlyEnd}]);
  assert.deepEqual(event.pref.start,earlyEnd);
  assert.deepEqual(event.pref.end,end);
  assert.equal(activeProhibition(day,end).key,'zawal');
});

test('6.0.1 · day, sunset, pre-dawn, previous full period, no rise and season edge',()=>{
  const rise = day.solarRise, set = day.solarSet;
  assert.equal(solarPeriod(rise,t).left,100);
  const mid = solarPeriod(new Date((+rise + +set)/2),t);
  assert.ok(mid.day && Math.abs(mid.left-50)<.01);
  assert.equal(mid.change, Math.round((set-rise-(t(-1).solarSet-t(-1).solarRise))/1000));
  const night = solarPeriod(set,t);
  assert.ok(!night.day && night.left===100);
  assert.equal(night.length, t(1).solarRise - set);
  assert.equal(solarPeriod(new Date(+rise-1),t).length, rise - t(-1).solarSet);
  assert.equal(solarPeriod(rise,()=>({solarRise:null})),null);
  assert.equal(periodText({...night,change:-42},false)[2][1],'42 seconds shorter');
  assert.equal(periodText({...mid,change:1},false)[2][1],'1 second longer');
  assert.doesNotMatch(JSON.stringify(periodText(mid,true)),/[a-z0-9]/i);
  const winter = calculatePrayerTimes(new Date(2026,11,21,12),65,25,120);
  assert.ok(winter.estimated && winter.ishraqStart>winter.sunrise && winter.ishraqStart<winter.zawalStart);
});

test('6.0.1 · merge morning entries once, preserve old tick, ignore invalid metadata',()=>{
  const early = {voluntary:{duha:true},morning:{ishraq:{time:+day.ishraqStart,count:2}},rakahs:{duha:2}};
  const both = {voluntary:{duha:true},morning:{...early.morning,duha:{time:+day.solarNoon-h,count:4}},rakahs:{duha:6}};
  const saved = mergeHistory({day:early},{day:both}).history.day;
  const loaded = migrateRecord(JSON.parse(JSON.stringify(saved)));
  assert.deepEqual(loaded.morning,both.morning);
  assert.equal(loaded.rakahs.duha,6);
  assert.deepEqual(loaded.voluntary,{duha:true});
  assert.deepEqual(migrateRecord({voluntary:{duha:true}}).voluntary,{duha:true});
  assert.equal(migrateRecord({...early,morning:{ishraq:{time:'x'}}}).morning,undefined);
});

test('6.0.1 · Bengali hover text keeps catalog numbers in Bengali and translates all constellations',()=>{
  const N = {...SKY_NAMES,lang:'bn'};
  for(const code of Object.keys(N.constellations)){
    const tip = tipCon({},code,6,{alt:65,az:45},N,{hr:99999,v:1,desig:'Alpha '+code});
    assert.doesNotMatch(tip.join(' '),/[a-z0-9]/i,code);
  }
  const star = tipStar({limMag:5},{hr:99999,desig:'Alpha Vir',v:1,bv:1,ra0:0,dec0:0,alt:20,az:50},N);
  assert.doesNotMatch(star.join(' '),/[a-z0-9]/i);
});

test('6.0.1 · Duha main arc with early Ishraq only, full-width prohibitions and contrast',()=>{
  const start = +day.sunrise;
  const metrics = {width:(s,fs)=>s.length*fs*.5,ink:(_,fs)=>({asc:.8*fs,desc:.2*fs})};
  const window = (k,from,to) => ({k,start:start+from*h,end:start+to*h});
  const segments = [{...window('morning',.5,5),inside:[{...window('duha',.5,5),earlyEnd:start+2*h}]},
    ...['fbsunrise','fbzawal','fbsunset'].map((k,i)=>({...window(k,i*5,i*5+.3),fb:true})),
    window('dhuhr',5.3,8),window('asr',8,10),window('maghrib',10.3,11),window('isha',11,14)];
  assert.equal(RC.LANES.length,1);
  for(const theme of APP_THEMES){
    const T = palette(theme,0.5);
    const {svg,subs,labels} = rollingRing(start,T,'en',segments,metrics);
    assert.deepEqual(subs,[]);assert.ok(labels.find(l=>l.k==='ishraq'&&l.rr===408.25));
    assert.ok(labels.some(l=>l.kind==='main' && l.text==='Duha' && l.shown));
    assert.match(svg,/rc-seg" data-k="morning"/);
    assert.doesNotMatch(svg,/data-k="duha"|data-lane="2"|NaN|undefined/);
    assert.ok(svg.includes('class="rc-fb-gap"'), 'forbidden windows are blank hit gaps');
    assert.ok(svg.includes('#FFFFFF'));
    assert.doesNotMatch(svg, /#AA7E31/i, 'no amber forbidden mark');
    for (const [,color] of svg.matchAll(/stop-color="(#[a-f\d]{6})"/gi)) {
      assert.ok(contrast(color,T.dark?'#000000':'#ffffff')>=4.5);
    }
  }
  assert.match(handMarkup(start),/fill="#FFFFFF" stroke="#000000"/);
  assert.doesNotMatch(handMarkup(start),/#C6FF00/i);
});

test('Duha stays on the main ring after Ishraq ends in either language',()=>{
  const start = +day.ishraqStart, end = +day.zawalStart;
  const earlyEnd = Math.floor((+day.sunrise + +day.solarNoon)/2);
  const event = Object.freeze({k:'duha',start,end,earlyEnd});
  const segments = [{k:'morning',start,end,inside:[event]}];
  const measure = {width:(s,fs)=>s.length*fs*.5,ink:(_,fs)=>({asc:.8*fs,desc:.2*fs})};
  for(const lang of ['en','bn']){
    const render = t => rollingRing(t,palette('Forest',0),lang,segments,measure);
    for(const now of [start-h,start,start+60000,earlyEnd,earlyEnd+h]){
      const {pieces,labels,subs,svg}=render(now);
      assert.deepEqual(pieces.map(({k,a,b})=>[k,a,b]),[...(now<earlyEnd?[['ishraq',Math.max(now,start),earlyEnd]]:[]),['morning',Math.max(now,earlyEnd),end]]);
      assert.ok(labels.some(l=>l.kind==='main' && l.text===(lang==='bn'?'দুহা':'Duha')));
      assert.deepEqual(subs.map(({k,a,b})=>[k,a,b]),[]);
      assert.ok(svg.includes('data-start="'+earlyEnd+'" data-end="'+end+'"'));
      if(now>=earlyEnd) assert.doesNotMatch(svg,/class="seg sub rc-sub"/);
    }
    assert.equal(render(end).pieces.length,0);
    assert.equal(segments[0].inside[0],event);
  }
});

const hour = 3600000;
const metrics = { width: (s, fs) => s.length * fs * .6, ink: (_, fs) => ({ asc: fs * .92, desc: fs * .29 }) };
const render = (now, segments, theme = 'Obsidian') => rollingRing(now, palette(theme, .5), 'en', segments, metrics);

test('ring-edge gem: the gem takes the active event colour, not a fixed accent', () => {
  const night = new Date(2026, 11, 20, 21, 0).getTime();
  const evening = render(night, [
    { k: 'isha', start: night - hour, end: night + 8 * hour, inside: [] },
    { k: 'fajr', start: night + 8 * hour, end: night + 9 * hour }
  ]);
  assert.equal(evening.active.k, 'isha');
  assert.match(evening.hand, /class="rc-hand now-tip" pointer-events="none" transform="rotate\(/);
  assert.match(evening.hand, /class="rc-hand-gem"/);
  assert.ok(evening.hand.includes(`fill="${evening.active.colour}"`), 'gem base matches the active band colour');
  assert.ok(evening.hand.indexOf('rc-hand-tail') < evening.hand.indexOf('rc-hand-gem'), 'short tail sits under the gem');
  assert.doesNotMatch(evening.hand, /rc-hand-body/, 'the long nail is gone');

  const morning = new Date(2026, 11, 20, 10, 0).getTime();
  const day = render(morning, [{ k: 'morning', start: morning - hour, end: morning + 2 * hour, inside: [] }]);
  assert.equal(day.active.k, 'morning');
  assert.notEqual(day.active.colour, evening.active.colour, 'different times give different band colours');
  assert.ok(day.hand.includes(`fill="${day.active.colour}"`), 'gem base follows the new time colour');
  assert.notEqual(day.hand, evening.hand);
});

test('forbidden windows are blank gaps and the gem matches the blank surface', () => {
  const now = new Date(2026, 11, 20, 12, 32).getTime();
  const segments = [
    { k: 'morning', start: now - 3 * hour, end: now - 60000, inside: [] },
    { k: 'fbzawal', fb: true, start: now - 60000, end: now + 120000 },
    { k: 'dhuhr', start: now + 180000, end: now + 3 * hour }
  ];
  const T = palette('Obsidian', .5);
  const R = render(now, segments);
  assert.equal(R.active.fb, true);
  assert.equal(R.active.colour, T.surface, 'the active pause uses the blank surface colour');
  assert.doesNotMatch(R.svg, /class="rc-fb-band"/, 'no visible forbidden band');
  assert.match(R.svg, /class="rc-fb-gap"[^>]*fill="transparent"/, 'transparent hit area keeps the pause tooltip');
  assert.doesNotMatch(R.svg, /class="rc-fb-gap"[^>]*stroke=/, 'blank gap has no stroke');
  assert.doesNotMatch(R.svg + R.hand, /#AA7E31/i, 'no amber remains');
  assert.doesNotMatch(R.svg, /<pattern/, 'no dotted pattern');
  assert.doesNotMatch(R.svg, /fill="url\(#rcfbsunrise\)|fill="url\(#rcfbzawal\)|fill="url\(#rcfbsunset\)"/, 'no patterned fill');
  assert.ok(R.hand.includes(`fill="${T.surface}"`), 'gem base takes the blank surface colour');
  assert.doesNotMatch(R.hand, /rc-hand-badge|⊘/, 'forbidden gem has no badge or glyph');
  assert.doesNotMatch(R.svg, /fblbl|fbpad|⊘/, 'forbidden bands have no glyph or pad');

  const later = render(now - hour, [
    { k: 'morning', start: now - 3 * hour, end: now - 60000, inside: [] },
    { k: 'fbzawal', fb: true, start: now - 60000, end: now + 120000 },
    { k: 'dhuhr', start: now + 180000, end: now + 3 * hour }
  ]);
  assert.notEqual(later.active.fb, true);
  assert.match(later.svg, /class="rc-fb-gap"/, 'inactive pause is still blank');
  assert.doesNotMatch(later.svg, /<pattern|#AA7E31/i, 'inactive pause has no dots or amber');

  const six = new Date(2026, 11, 20, 6, 0).getTime();
  const whole = render(six, [
    { k: 'fajr', start: six - hour, end: six + hour },
    { k: 'fbsunrise', fb: true, start: six + hour, end: six + 1.4 * hour },
    { k: 'ishraq', start: six + 1.4 * hour, end: six + 2 * hour },
    { k: 'morning', start: six + 2 * hour, end: six + 6 * hour, inside: [] },
    { k: 'fbzawal', fb: true, start: six + 6 * hour, end: six + 6.1 * hour },
    { k: 'dhuhr', start: six + 6.2 * hour, end: six + 8 * hour },
    { k: 'asr', start: six + 8 * hour, end: six + 10 * hour },
    { k: 'fbsunset', fb: true, start: six + 10 * hour, end: six + 10.4 * hour },
    { k: 'maghrib', start: six + 10.4 * hour, end: six + 11 * hour },
    { k: 'isha', start: six + 11 * hour, end: six + 14 * hour }
  ]);
  const gaps = [...whole.svg.matchAll(/class="rc-fb-gap"/g)];
  assert.equal(gaps.length, 3, 'all three pauses are blank gaps');
  assert.doesNotMatch(whole.svg, /class="rc-fb-band"|#AA7E31/i, 'no pause has a visible band or amber');

  for (const theme of ['Obsidian', 'Porcelain', 'Parchment', 'Lagoon']) {
    const P = palette(theme, .5), F = render(now, segments, theme);
    assert.equal(F.active.colour, P.surface, theme + ': pause uses the blank surface');
    assert.ok(F.hand.includes(`fill="${P.surface}"`), theme + ': gem base matches the blank surface');
  }
});

test('the gem reads on every theme without losing the active colour', () => {
  const now = new Date(2026, 11, 20, 21, 0).getTime();
  const segments = [{ k: 'isha', start: now - hour, end: now + 8 * hour, inside: [] }];
  for (const theme of ['Obsidian', 'Porcelain', 'Parchment', 'Lagoon']) {
    const R = render(now, segments, theme);
    assert.ok(R.hand.includes(`fill="${R.active.colour}"`), theme + ': gem fill follows the active colour');
    assert.match(R.hand, /class="rc-hand-gem"[\s\S]*?stroke="#(?:000000|FFFFFF)"/i, theme + ': gem gets a black or white edge');
  }
});
