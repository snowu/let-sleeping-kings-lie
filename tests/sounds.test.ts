import { expect, test } from 'vitest';
import { FILES, LOOPS } from '../src/audio/sound';

test('every sound the game names is there, and nothing it does not', () => {
  const files = Object.keys(import.meta.glob('../public/sound/*.mp3')).map((f) => f.replace('../public/sound/', '').replace('.mp3', ''));
  expect(files.sort()).toEqual([...new Set([...Object.values(FILES).flat(), ...Object.values(LOOPS)])].sort());
});
