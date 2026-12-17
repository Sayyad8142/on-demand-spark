import { describe,it,expect } from 'vitest';
import { rankEarners,parseEarningsBoard,type EarningsWorker } from '../earningsLeaderboard';
const worker = (id:string, today:number, week:number, month:number):EarningsWorker => ({id,full_name:id,photo_url:null,isMe:id==='a',
  level:'Standard',reviewCount:1,reviewAverage:5,jobsToday:1,earningsToday:today,earningsWeek:week,earningsMonth:month});
describe('earnings only display ranking',() => {
  const workers=[worker('a',100,900,1000),worker('b',500,500,2000),worker('c',300,600,3000)];
  it.each([['today',['b','c','a']],['week',['a','c','b']],['month',['c','b','a']]] as const)('orders %s without changing the other totals',(period,ids) => {
    const ranked=rankEarners(workers,period); expect(ranked.map(w=>w.id)).toEqual(ids);
    expect(ranked.find(w=>w.isMe)?.earningsRank).toBe(period==='week'?1:3);
    expect(ranked.find(w=>w.id==='a')).toMatchObject({earningsToday:100,earningsWeek:900,earningsMonth:1000});
  });
  it('shares competition ranks and medals for equal earnings, independent of jobs/performance',() => {
    const r=rankEarners([worker('b',100,0,0),worker('a',100,0,0),worker('c',50,0,0)],'today');
    expect(r.map(w=>[w.id,w.earningsRank,w.medal])).toEqual([['a',1,'🥇'],['b',1,'🥇'],['c',3,'🥉']]);
  });
  it('does not give zero earners ranks or medals',() => {
    expect(rankEarners([worker('a',0,0,0)],'today')[0]).toMatchObject({earningsRank:null,medal:null});
  });
  const board=(workers:unknown[])=>({version:1,updatedAt:'2026-12-17T12:00:00Z',workers});
  it('projects only required fields',()=> {
    expect(parseEarningsBoard(board([{...workers[0],bank_account:'private'}])).workers[0]).not.toHaveProperty('bank_account');
  });
  it.each([NaN,-1,Infinity,'100',null])('rejects an invalid earnings amount %s',value => {
    expect(()=>parseEarningsBoard(board([{...workers[0],earningsWeek:value}]))).toThrow();
  });
  it('refuses duplicates and ambiguous own identity',()=> {
    expect(()=>parseEarningsBoard(board([workers[0],workers[0]]))).toThrow();
    expect(()=>parseEarningsBoard(board([workers[0],{...workers[1],isMe:true}]))).toThrow();
  });
});