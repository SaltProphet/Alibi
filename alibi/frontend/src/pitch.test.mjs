import {test} from 'node:test';
import assert from 'node:assert/strict';
import {estimatePitch,noteFromHz,summarizePitch} from './pitch.js';
function tone(f,sr=48000,partials=[1]) {return Float32Array.from({length:4096},(_,i)=>.15*partials.reduce((s,a,j)=>s+a*Math.sin(2*Math.PI*f*(j+1)*i/sr),0))}
test('measures bass through singing notes at common sample rates',()=>{for(const sr of [44100,48000,96000])for(const hz of [55,82.407,110,146.832,220,440,880]){const v=estimatePitch(tone(hz,sr),sr);assert.ok(v.hz&&Math.abs(v.hz-hz)/hz<.02,`${sr}: ${hz} -> ${v.hz}`)}});
test('measures harmonic-rich voiced input',()=>{const v=estimatePitch(tone(110,48000,[.4,1,.7,.3]),48000);assert.ok(Math.abs(v.hz-110)<2)});
test('rejects silence and low noise',()=>{assert.equal(estimatePitch(new Float32Array(4096),48000).hz,null);assert.equal(estimatePitch(Float32Array.from({length:4096},(_,i)=>.0001*Math.sin(i*1.3)),48000).hz,null)});
test('note names include correct octave and cents',()=>{assert.equal(noteFromHz(110).name,'A2');assert.equal(noteFromHz(220).name,'A3');assert.equal(noteFromHz(440).name,'A4');assert.equal(noteFromHz(185).name,'F♯3');assert.equal(noteFromHz(440).cents,0)});
test('robust range excludes sparse extremes',()=>{const entries=[55,...Array(20).fill(110),...Array(20).fill(146.83),880].map(hz=>({hz}));const s=summarizePitch(entries);assert.equal(s.low.name,'A2');assert.equal(s.high.name,'D3');assert.equal(s.min.name,'A1');assert.equal(s.max.name,'A5');assert.equal(summarizePitch(entries.slice(0,4)),null)});
