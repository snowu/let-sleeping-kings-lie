import { expect, test } from 'vitest';
import { MEN, SPOKEN } from '../src/audio/sound';

test('every line has been spoken by every man, and nothing else is there', () => {
  const files = Object.keys(import.meta.glob('../public/sound/say/*.mp3')).map((f) => f.replace('../public/sound/', '').replace('.mp3', ''));
  expect(files.sort()).toEqual([...SPOKEN].sort());
  expect(SPOKEN.length % MEN).toBe(0);
});
