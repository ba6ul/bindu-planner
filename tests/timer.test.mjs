import { test } from 'node:test';
import assert from 'node:assert/strict';
import { remainingSeconds, nextMode, sessionsDone } from '../public_html/assets/timer.mjs';
test('elapsed time remains accurate after background throttling',()=>{assert.equal(remainingSeconds({deadline:1500000,remaining:1500},1499001),1);assert.equal(remainingSeconds({deadline:1500000,remaining:1500},1800000),0)});
test('paused timer does not advance',()=>assert.equal(remainingSeconds({deadline:null,remaining:600},99999999),600));
test('long break follows every fourth completed focus',()=>{assert.equal(nextMode('focus',3),'short');assert.equal(nextMode('focus',4),'long');assert.equal(nextMode('long',4),'focus');assert.equal(nextMode('focus',0),'short')});

test('the number of sessions before a long break can be changed',()=>{assert.equal(nextMode('focus',4,6),'short');assert.equal(nextMode('focus',6,6),'long');assert.equal(nextMode('focus',1,1),'long')});
test('a set fills up, stays full for its long break, then starts again',()=>{assert.equal(sessionsDone('focus',0,4),0);assert.equal(sessionsDone('short',2,4),2);assert.equal(sessionsDone('long',4,4),4);assert.equal(sessionsDone('focus',4,4),0);assert.equal(sessionsDone('focus',5,4),1)});
