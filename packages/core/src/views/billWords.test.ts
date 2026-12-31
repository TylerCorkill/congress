import { describe, expect, test } from '@jest/globals';
import { sectionLoading } from './billWords';

describe('billWords', () => {
  test('the loading rows name their section', () => {
    expect(sectionLoading('The vote')).toBe('Loading \u201cThe vote\u201d');
  });
});
