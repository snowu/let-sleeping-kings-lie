/** The PS2 look, for comparing: add ?ps2 to the address. */
export const PS2 = typeof location !== 'undefined' && new URLSearchParams(location.search).has('ps2');
