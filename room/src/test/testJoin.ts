import type { JoinPayload, StartPayload } from '../handshake';

/** Fictitious join data in the shape of contracts/live/v1 `join.default.json`. */
export const testJoin: JoinPayload = {
  meetingNumber: '987654321012',
  passcode: 'fake-passcode-7Hq2',
  signature: 'fake-signature-for-tests-only',
  userName: 'Aluna Teste',
  userEmail: '0123456789abcdef0123456789abcdef@alunos.oglab.invalid',
  registrantToken: 'fake-registrant-token-Zx81',
};

/** Fictitious start data in the shape of contracts/academy/v1 `live-class-schedule.start.json`. */
export const testStart: StartPayload = {
  meetingNumber: '987654321012',
  passcode: 'fake-passcode-7Hq2',
  signature: 'fake-host-signature-for-tests-only',
  userName: 'Professora Teste',
  zak: 'fake-host-key-Qp37',
};

/** The values that must never outlive the room's session. */
export const testSecrets: readonly string[] = [
  testJoin.signature,
  testJoin.passcode,
  testJoin.registrantToken,
  testStart.signature,
  testStart.zak,
];
