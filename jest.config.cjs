/**
 * Jest config.
 *
 * Defects batch (2026-12-11): the Firestore rules specs
 * (tests/*.rules.spec.ts) need a running emulator — without one every
 * test fails ECONNREFUSED and drowns the real unit signature (239 of
 * the 256 local failures were this alone). CI already separates them:
 * the unit job excludes them, the rules_emulator job runs them under
 * `firebase emulators:exec`, which sets FIRESTORE_EMULATOR_HOST.
 * Mirror that here: ignore the rules specs unless the emulator env
 * is present, so a local `jest` reports the same signature CI sees
 * and the emulator job still runs every spec.
 */
const emulatorUp = Boolean(process.env.FIRESTORE_EMULATOR_HOST);

/** @type {import('ts-jest').JestConfigWithTsJest} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testPathIgnorePatterns: emulatorUp
    ? ['/node_modules/']
    : ['/node_modules/', '\\.rules\\.spec\\.ts$'],
};
