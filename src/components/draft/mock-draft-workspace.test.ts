import {describe,it,expect} from 'vitest';
import {assignPlayer,availableBefore,clearPick,emptyWorkspace,fallbackOrder,getNextSlot,newScenario,normalizeOrder,readWorkspace,slotKey} from './mock-draft-workspace';
describe('manual mock draft workspace',()=>{
 it('selects and replaces any pick without duplicating players',()=>{const a=assignPlayer({},'1.3','a');expect(assignPlayer(a,'1.4','a')).toBe(a);expect(assignPlayer(a,'1.3','b')).toEqual({'1.3':'b'});expect(clearPick(a,'1.3')).toEqual({});});
 it('advances past filled picks, wraps to unfilled slots, and preserves gaps',()=>{const slots=fallbackOrder();expect(getNextSlot(slots,{'1.2':'a'},1)?.slot).toBe(3);expect(getNextSlot(slots,{},48)?.slot).toBe(1);});
 it('calculates availability before a pick and flags incomplete projections',()=>{const a=availableBefore({'1.1':'a','1.3':'b','1.4':'c'},fallbackOrder(),4);expect([...a.taken]).toEqual(['a','b']);expect(a.unfilled).toBe(1);});
 it('keeps independent named scenarios when order ownership changes',()=>{const state=emptyWorkspace();state.drafts=[{...newScenario('a','First',''),selections:{'1.1':'smith'}},{...newScenario('b','Second',''),selections:{'1.1':'becker'}}];state.order=normalizeOrder(fallbackOrder().map(p=>({...p,ownerTeam:'Traded '+p.slot})));const loaded=readWorkspace(JSON.stringify(state));expect(loaded.drafts.map(d=>d.selections['1.1'])).toEqual(['smith','becker']);expect(loaded.order[0].ownerTeam).toBe('Traded 1');expect(slotKey(loaded.order[0])).toBe('1.1');});
 it('normalizes order without leaking extra server payload and rejects duplicate slots',()=>{const raw=[{round:1,slot:1,ownerTeam:'Team A',privateNotes:'never persisted'},{round:1,slot:1,ownerTeam:'Team B'},{round:5,slot:1,ownerTeam:'Invalid'}];expect(normalizeOrder(raw)).toEqual([{round:1,slot:1,ownerTeam:'Team A'}]);});
 it('rejects unknown browser data rather than silently destroying it',()=>{expect(()=>readWorkspace('{"version":2}')).toThrow();});
});
