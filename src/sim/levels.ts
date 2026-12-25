import { crypt } from './crypt';
import { estate } from './estate';
import { tower } from './tower';
import { Level, vault01 } from './vault-01';

/** The handcrafted heists, in order. Each is the same every time. */
export const LEVELS: { id: string; name: string; brief: string; make: () => Level }[] = [
  { id: 'vault-01', name: 'The Old Vault', brief: 'One hall, one vault, three guards. Small, and a good place to learn.', make: vault01 },
  { id: 'estate', name: "The King's Estate", brief: 'A walled estate by moonlight: rooftops, ramparts, a chapel, a garden, and eighteen guards.', make: estate },
  { id: 'tower', name: 'The Bell Tower', brief: 'Seven floors, one crown at the top, and guards who take the stairs. When the bell rings, nobody can hear you.', make: tower },
  { id: 'crypt', name: 'The Kings Below', brief: 'Guards above, the dead below. They are blind, they hear everything, and they fear light.', make: crypt },
];
