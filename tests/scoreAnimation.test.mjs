import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ScoreAnimation} from '../src/scoreAnimation.ts';

test('one point never dips below the original score, even with an earlier frame timestamp',()=>{
 const counter=new ScoreAnimation(41);counter.setTarget(42,1000);
 assert.equal(counter.sample(995),41);
 const values=[1000,1016,1032,1064,1128,1140,1200].map(t=>counter.sample(t));
 assert.ok(values.every(n=>n===41||n===42));assert.equal(values.at(-1),42);
 for(let i=1;i<values.length;i++)assert.ok(values[i]>=values[i-1]);
 assert.equal(counter.sample(900),42);
});

test('large gains are fast initially, slow down toward the end and finish exactly',()=>{
 const counter=new ScoreAnimation(100);counter.setTarget(725,0);
 const values=[0,200,400,600,800,1000].map(t=>counter.sample(t));
 assert.ok(values.every(Number.isInteger));
 const gains=values.slice(1).map((value,i)=>value-values[i]);
 for(let i=1;i<gains.length;i++)assert.ok(gains[i]<=gains[i-1]);
 assert.equal(values.at(-1),725);assert.ok(values.every(n=>n>=100&&n<=725));
});

test('rapid new moves continue from the displayed value and repeated targets do not restart',()=>{
 const counter=new ScoreAnimation(0);counter.setTarget(200,100);
 const before=counter.sample(200);counter.setTarget(205,200);
 assert.equal(counter.sample(199),before);counter.setTarget(205,250);
 let last=before;
 for(let t=216;t<=1400;t+=16){const next=counter.sample(t);assert.ok(next>=last&&next<=205);last=next;}
 assert.equal(last,205);
});

test('server correction, reduced motion and a new match use their exact scores',()=>{
 const counter=new ScoreAnimation(50);counter.setTarget(100,0);counter.sample(100);
 counter.setTarget(40,110);assert.equal(counter.sample(120),40);
 counter.setTarget(90,130,true);assert.equal(counter.sample(130),90);
 assert.equal(new ScoreAnimation(0).sample(200),0);
});
