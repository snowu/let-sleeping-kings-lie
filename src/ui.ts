/** Whether you are playing with your fingers. Set by the first thing that touches the screen, or by the kind of device. */
export const ui = { touch: matchMedia('(hover: none) and (pointer: coarse)').matches };
