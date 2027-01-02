import { describe, it, expect } from 'vitest';
import { alignImageAlts, positionalImageAlts } from './product-image-alts';
describe('photograph identity and contextual descriptions', () => {
 it('replacement never carries text from the removed photograph',()=>expect(alignImageAlts(['purse'],['Purse'],['cushion'])).toEqual(['']));
 it('reordering retains entered context with each photograph',()=>expect(alignImageAlts(['a','b'],['Front','Detail'],['b','a'])).toEqual(['Detail','Front']));
 it('removal and addition retain only unchanged descriptions',()=>expect(alignImageAlts(['a','b'],['Front','Detail'],['b','c'])).toEqual(['Detail','']));
 it('ignores orphaned descriptions before selecting/uploading another photo',()=>expect(positionalImageAlts(['a'],['Front','Old purse'])).toEqual(['Front']));
});
