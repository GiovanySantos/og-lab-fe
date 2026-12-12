import { describe, expect, it } from 'vitest';

import publicChangesDefault from '../../../../contracts/diaries/v1/public-changes.default.json';
import publicDiariesDefault from '../../../../contracts/diaries/v1/public-diaries.default.json';
import publicDiaryDefault from '../../../../contracts/diaries/v1/public-diary.default.json';
import publicMessagesDefault from '../../../../contracts/diaries/v1/public-messages.default.json';
import publicNotFound from '../../../../contracts/diaries/v1/public-not-found.json';
import publicRateLimited from '../../../../contracts/diaries/v1/public-rate-limited.json';
import { HttpError } from '../../../lib/httpErrors';
import { DiariesContractError } from '../api/diaryFields';
import {
  isPublicNotFound,
  isPublicRateLimited,
  parsePublicDiary,
  parsePublicDiaryBody,
  parsePublicDiaryPage,
  parsePublicMessage,
  parsePublicMessageChanges,
  parsePublicMessagePage,
} from './publicDiariesContract';

describe('the public shapes of contracts/diaries/v1', () => {
  it('reads the public fixtures', () => {
    expect(parsePublicDiaryPage(publicDiariesDefault.body).diaries[0]?.owner.nickname).toBe('aninha');
    expect(parsePublicDiaryBody(publicDiaryDefault.body).title).toBe('Northern Lights no armário');
    const page = parsePublicMessagePage(publicMessagesDefault.body);
    expect(page.messages).toHaveLength(3);
    expect(page.nextBefore).toBeNull();
    const changes = parsePublicMessageChanges(publicChangesDefault.body);
    expect(changes.messages.map((item) => item.author.nickname)).toEqual(['zion']);
    expect(changes.deletedIds).toHaveLength(1);
  });

  it('refuses public changes that carry a member message', () => {
    const member = { ...publicChangesDefault.body.messages[0], canEdit: false, canDelete: false, canReport: true };

    expect(() => parsePublicMessageChanges({ ...publicChangesDefault.body, messages: [member] })).toThrow(DiariesContractError);
  });

  it('refuses a public body that says more or less than the contract', () => {
    const diary = publicDiaryDefault.body.diary;
    const message = publicMessagesDefault.body.messages[0];

    expect(() => parsePublicDiary({ ...diary, visibility: 'public' })).toThrow(DiariesContractError);
    expect(() => parsePublicDiary({ ...diary, isOwner: false })).toThrow(DiariesContractError);
    expect(() => parsePublicDiary({ ...diary, title: 3 })).toThrow(DiariesContractError);
    expect(() => parsePublicDiary({ ...diary, createdAt: 'ontem' })).toThrow(DiariesContractError);
    expect(() => parsePublicDiary({ ...diary, owner: { nickname: 'a', accountId: 'x' } })).toThrow(DiariesContractError);
    expect(() => parsePublicMessage({ ...message, canReport: true })).toThrow(DiariesContractError);
    expect(() => parsePublicMessage({ ...message, text: null })).toThrow(DiariesContractError);
    expect(() => parsePublicMessage({ ...message, editedAt: 'x' })).toThrow(DiariesContractError);
    expect(() => parsePublicDiaryPage({ diaries: [] })).toThrow(DiariesContractError);
    expect(() => parsePublicDiaryPage({ diaries: [], nextCursor: '' })).toThrow(DiariesContractError);
    expect(() => parsePublicDiaryBody({})).toThrow(DiariesContractError);
    expect(() => parsePublicMessagePage({ messages: {}, nextBefore: null })).toThrow(DiariesContractError);
    expect(() => parsePublicMessagePage({ messages: [], nextBefore: 'x'.repeat(201) })).toThrow(DiariesContractError);
  });

  it('tells the not-found and the rate limit from the rest', () => {
    expect(isPublicNotFound(new HttpError(publicNotFound.status, publicNotFound.body.error))).toBe(true);
    expect(isPublicRateLimited(new HttpError(publicRateLimited.status, publicRateLimited.body.error))).toBe(true);
    expect(isPublicNotFound(new HttpError(503, 'x'))).toBe(false);
    expect(isPublicRateLimited(new Error('x'))).toBe(false);
  });
});
