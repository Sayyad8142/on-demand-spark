import { describe,it,expect } from 'vitest';
import { parseScoreHistory,scoreDelta } from '../performanceScoreHistory';
const entry={event_id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',sequence:'9007199254740993',reason_code:'booking_completed',reason_codes:['booking_completed'],previous_score:'29.25',updated_score:'34.25',difference:'5.00',component_changes:{completed:{previous:'0.00',updated:'5.00',difference:'5.00'}},booking_id:null,policy_version:'current-v1',server_at:'2026-12-17T08:00:00Z'};
const summary={contract_version:1,available:true,items:[entry],next_cursor:null,opening_score:'29.25',current_score:'34.25',total_difference:'5.00',reconciled:true};
describe('server score history display contract',()=>{
 it('accepts the additive coverage contract but rejects partial or malformed metadata',()=>{
  expect(parseScoreHistory({...summary,tracking_start:'2026-12-01T00:00:00+05:30',history_complete:true,history_revision:'1'}).history_complete).toBe(true);
  expect(parseScoreHistory(summary).history_complete).toBe(false);
  for(const fields of [{tracking_start:'bad',history_complete:true,history_revision:'1'},{history_complete:true},{tracking_start:null,history_complete:'true',history_revision:'1'}]) expect(()=>parseScoreHistory({...summary,...fields})).toThrow();
 });
 it('preserves exact decimal strings and large cursors without calculating history',()=>{const h=parseScoreHistory(summary);expect(h.items[0].sequence).toBe('9007199254740993');expect(h.items[0].difference).toBe('5.00');expect(h.current_score).toBe('34.25');});
 it('renders positive and negative actual deltas without rounding',()=>{expect(scoreDelta('0.000001')).toBe('+0.000001');expect(scoreDelta('-5.00')).toBe('−5.00');});
 it('rejects wrong contract, numeric/coerced amounts, zero deltas and malformed components',()=>{for(const x of [{...summary,contract_version:2},{...summary,items:[{...entry,difference:5}]},{...summary,items:[{...entry,difference:'0.00'}]},{...summary,items:[{...entry,component_changes:{completed:{previous:null,updated:'oops',difference:null}}}]}])expect(()=>parseScoreHistory(x)).toThrow();});
 it('fails closed on duplicate/unordered sequences and oversized pages',()=>{expect(()=>parseScoreHistory({...summary,items:[entry,entry]})).toThrow();expect(()=>parseScoreHistory({...summary,items:Array(21).fill(entry)})).toThrow();});
 it('missing ledger never invents historical events',()=>{expect(parseScoreHistory({contract_version:1,available:false}).items).toEqual([]);});
});
