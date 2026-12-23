import { describe, expect, it } from 'vitest';

import accountRemove from '../../../../contracts/second-factor/v1/account-remove.default.json';
import accountDefault from '../../../../contracts/second-factor/v1/account.default.json';
import accountNone from '../../../../contracts/second-factor/v1/account.none.json';
import codeInvalid from '../../../../contracts/second-factor/v1/code-invalid.json';
import codeRequired from '../../../../contracts/second-factor/v1/code-required.json';
import enrollDefault from '../../../../contracts/second-factor/v1/enroll.default.json';
import enrollmentRequired from '../../../../contracts/second-factor/v1/enrollment-required.json';
import factorNameTaken from '../../../../contracts/second-factor/v1/factor-name-taken.json';
import lastFactor from '../../../../contracts/second-factor/v1/last-factor.json';
import recentCodeRequired from '../../../../contracts/second-factor/v1/recent-code-required.json';
import removeDefault from '../../../../contracts/second-factor/v1/remove.default.json';
import statusCodeRequired from '../../../../contracts/second-factor/v1/status.code-required.json';
import statusEnrollmentRequired from '../../../../contracts/second-factor/v1/status.enrollment-required.json';
import statusOff from '../../../../contracts/second-factor/v1/status.off.json';
import statusOn from '../../../../contracts/second-factor/v1/status.on.json';
import tooManyFactors from '../../../../contracts/second-factor/v1/too-many-factors.json';
import verifyDefault from '../../../../contracts/second-factor/v1/verify.default.json';
import verifyRemember from '../../../../contracts/second-factor/v1/verify.remember.json';
import { parseSessionBody } from '../../auth/authContract';
import { HttpError } from '../../../lib/http';
import { formatDeviceDate, groupSecret, readCode, secondFactorFailureMessage } from '../secondFactorText';
import {
  SecondFactorContractError,
  isSecondFactorRefusal,
  parseAccountBody,
  parseEnrollBody,
  parseNoContent,
  parseStatusBody,
  secondFactorRefusals,
} from './secondFactorContract';

const celular = { id: '7a3e9c15-2b4d-4f6a-8c1e-5d9b0a7f3e24', name: 'Celular', createdAt: '2026-12-23T14:05:12.000Z' };

describe('the second factor contract validator', () => {
  it('reads every status fixture', () => {
    expect(parseStatusBody(statusOff.body)).toEqual({
      level: 'aal1',
      codeRequired: false,
      enrollmentRequired: false,
      requiredFrom: '2026-12-30T14:00:00.000Z',
      devices: [],
    });
    expect(parseStatusBody(statusOn.body)).toMatchObject({ level: 'aal2', codeRequired: false, devices: statusOn.body.secondFactor.factors });
    expect(statusOn.body.secondFactor.factors[0]).toEqual(celular);
    expect(parseStatusBody(statusCodeRequired.body)).toMatchObject({ level: 'aal1', codeRequired: true, devices: [celular] });
    expect(parseStatusBody(statusEnrollmentRequired.body)).toMatchObject({ enrollmentRequired: true, devices: [] });
  });

  it('accepts a status with no requirement date', () => {
    const body = { secondFactor: { ...statusOff.body.secondFactor, requiredFrom: null } };
    expect(parseStatusBody(body).requiredFrom).toBeNull();
  });

  it.each([
    ['no body', null],
    ['an extra key', { ...statusOff.body, more: true }],
    ['a status missing a key', { secondFactor: { level: 'aal1' } }],
    ['an unknown level', { secondFactor: { ...statusOff.body.secondFactor, level: 'aal3' } }],
    ['a codeRequired that is not a boolean', { secondFactor: { ...statusOff.body.secondFactor, codeRequired: 'no' } }],
    ['an enrollmentRequired that is not a boolean', { secondFactor: { ...statusOff.body.secondFactor, enrollmentRequired: 1 } }],
    ['a date off its shape', { secondFactor: { ...statusOff.body.secondFactor, requiredFrom: '2026-12-30' } }],
    ['devices that are not a list', { secondFactor: { ...statusOff.body.secondFactor, factors: {} } }],
    ['a device with an extra key', { secondFactor: { ...statusOff.body.secondFactor, factors: [{ ...celular, secret: 'x' }] } }],
    ['a device id that is not a uuid', { secondFactor: { ...statusOff.body.secondFactor, factors: [{ ...celular, id: '1' }] } }],
    ['a device with no name', { secondFactor: { ...statusOff.body.secondFactor, factors: [{ ...celular, name: '' }] } }],
    ['a device name that is not text', { secondFactor: { ...statusOff.body.secondFactor, factors: [{ ...celular, name: 3 }] } }],
    ['a device date that is no instant', { secondFactor: { ...statusOff.body.secondFactor, factors: [{ ...celular, createdAt: '2026-13-45T99:00:00.000Z' }] } }],
  ])('refuses a status with %s', (_, body) => {
    expect(() => parseStatusBody(body)).toThrow(SecondFactorContractError);
  });

  it('reads another account\u2019s devices', () => {
    expect(parseAccountBody(accountDefault.body)).toEqual([celular]);
    expect(parseAccountBody(accountNone.body)).toEqual([]);
    expect(() => parseAccountBody({ secondFactor: { factors: [], level: 'aal2' } })).toThrow(SecondFactorContractError);
    expect(() => parseAccountBody({})).toThrow(SecondFactorContractError);
  });

  it('reads a registration under way', () => {
    expect(parseEnrollBody(enrollDefault.body)).toEqual(enrollDefault.body.enrollment);
    expect(enrollDefault.body.enrollment.factorId).toBe('e2b7d4a9-1c6f-4a3e-9d8b-7f0c5e2a1b46');
  });

  it.each([
    ['an extra key', { enrollment: { ...enrollDefault.body.enrollment, name: 'Celular' } }],
    ['a factor id that is not a uuid', { enrollment: { ...enrollDefault.body.enrollment, factorId: 'x' } }],
    ['a QR code that is not an SVG data URL', { enrollment: { ...enrollDefault.body.enrollment, qrCode: 'https://example.com/qr.png' } }],
    ['a key that is not base32', { enrollment: { ...enrollDefault.body.enrollment, secret: 'abc1' } }],
    ['a URI that is not otpauth', { enrollment: { ...enrollDefault.body.enrollment, uri: 'https://example.com' } }],
    ['no enrollment', { factorId: enrollDefault.body.enrollment.factorId }],
  ])('refuses a registration with %s', (_, body) => {
    expect(() => parseEnrollBody(body)).toThrow(SecondFactorContractError);
  });

  it('reads the 204s and refuses a body in their place', () => {
    expect(parseNoContent(removeDefault.body)).toBeNull();
    expect(parseNoContent(accountRemove.body)).toBeNull();
    expect(() => parseNoContent({})).toThrow(SecondFactorContractError);
  });

  it('reads both verify fixtures as session bodies', () => {
    expect(parseSessionBody(verifyDefault.body)).not.toBeNull();
    expect(parseSessionBody(verifyRemember.body)).not.toBeNull();
    expect(verifyRemember.headers['Set-Cookie']).toContain('Max-Age=');
    expect(verifyDefault.headers['Set-Cookie']).not.toContain('Max-Age=');
  });
});

describe('the second factor refusals', () => {
  const fixtures = {
    codeRequired,
    enrollmentRequired,
    codeInvalid,
    factorNameTaken,
    tooManyFactors,
    lastFactor,
    recentCodeRequired,
  } as const;

  it.each(Object.entries(fixtures))('pins %s to its fixture', (name, fixture) => {
    expect(secondFactorRefusals).toHaveProperty(name, { status: fixture.status, error: fixture.body.error });
  });

  it('tells each refusal apart by status and text', () => {
    const error = new HttpError(codeRequired.status, codeRequired.body.error);

    expect(isSecondFactorRefusal(error, 'codeRequired')).toBe(true);
    expect(isSecondFactorRefusal(error, 'enrollmentRequired')).toBe(false);
    expect(isSecondFactorRefusal(new HttpError(500, codeRequired.body.error), 'codeRequired')).toBe(false);
  });
});

describe('the second factor texts', () => {
  it.each([
    [factorNameTaken, 'Você já tem um aparelho com esse nome. Escolha outro.'],
    [tooManyFactors, 'Você já tem 5 aparelhos, o máximo. Remova um antes de adicionar outro.'],
    [lastFactor, 'Esse é o seu único aparelho. Cadastre outro antes de remover este.'],
  ])('says %j in pt-BR', (fixture, message) => {
    expect(secondFactorFailureMessage(new HttpError(fixture.status, fixture.body.error))).toBe(message);
  });

  it('names a burst, a bad name and anything else', () => {
    expect(secondFactorFailureMessage(new HttpError(429, 'x'))).toMatch(/^Muitas tentativas/);
    expect(secondFactorFailureMessage(new HttpError(400, 'x'))).toBe('Confira o nome do aparelho: de 1 a 32 caracteres.');
    expect(secondFactorFailureMessage(new HttpError(codeRequired.status, codeRequired.body.error))).toBe(
      'Não foi possível concluir agora. Tente de novo em instantes.',
    );
    expect(secondFactorFailureMessage(new Error('offline'))).toBe('Não foi possível concluir agora. Tente de novo em instantes.');
  });

  it('reads six digits, with or without spaces', () => {
    expect(readCode('123456')).toBe('123456');
    expect(readCode(' 123 456 ')).toBe('123456');
    expect(readCode('12345')).toBeNull();
    expect(readCode('12345a')).toBeNull();
  });

  it('groups the key and dates a device', () => {
    expect(groupSecret('JBSWY3DPEHPK3PXP')).toBe('JBSW Y3DP EHPK 3PXP');
    expect(groupSecret('JBSWY3DPEH==')).toBe('JBSW Y3DP EH');
    expect(groupSecret('')).toBe('');
    expect(formatDeviceDate('2026-12-23T14:05:12.000Z')).toMatch(/^2[23]\/12\/2026$/u);
  });
});
