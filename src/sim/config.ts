/** Every number worth tuning. Distances in metres, times in seconds, angles in degrees. */
export const CONFIG = {
  step: 1 / 60,

  player: {
    radius: 0.3,
    crouchSpeed: 1.4,
    walkSpeed: 2.8,
    runSpeed: 4.6,
    accelTime: 0.12,
    eyeStand: 1.6,
    eyeCrouch: 0.9,
    lean: 0.45,
    leanTime: 0.16,
    reach: 1.7,
    /** A roll: low, quick and a little loud, then a moment to get up. No faster than running, all told. */
    rollSpeed: 5.6,
    rollTime: 0.45,
    rollRise: 0.25,
    /** From the start of one roll to the next. */
    rollEvery: 1.1,
    /** From within the leaves, how far you can reach to pull someone in, and how long it takes. */
    pullReach: 2.5,
    pullTime: 0.6,
  },

  noise: {
    crouch: 1,
    roll: 4,
    /** Dragging someone into the leaves. */
    pull: 3,
    walk: 5,
    run: 11,
    mossFactor: 0.5,
    boardFactor: 1.4,
    grassFactor: 0.7,
    leafFactor: 1.2,
    gravelFactor: 1.5,
    /** Every noise you make under the chapel's roof carries this much further. */
    echoFactor: 1.6,
    /** The rope creaks as you climb or slide while you hang: how far, and how often in metres. */
    creak: 3.5,
    strideRope: 0.8,
    /** Added for every storey you fall beyond the first. */
    fallFurther: 5,
    /** What the boots from the secret room do to your footsteps. */
    bootFactor: 0.5,
    /** Dropping a floor, standing or crouched; the hook biting a ledge; pushing a false wall. */
    fall: 9,
    fallCrouched: 6,
    hook: 6,
    secret: 4,
    wallFactor: 0.5,
    door: 5,
    blow: 20,
    /** The crown chinks when you do not creep, and moss does not help. */
    clinkWalk: 7,
    clinkRun: 14,
    /** Distance covered between footfalls. */
    strideCrouch: 1.0,
    strideWalk: 1.5,
    strideRun: 2.0,
  },

  /** Seconds the pedestal takes to grind up once the crown is off it. Then a guard comes. */
  pedestalTime: 4,

  hook: {
    range: 14,
    /** How near a ledge the throw must pass to catch it. */
    grab: 1.1,
    speed: 7,
    /** Up and down the rope while you hang. Silent. */
    ropeSpeed: 1.6,
    /** Letting yourself down. It is silent. */
    lowerSpeed: 3,
  },
  gravity: 16,

  bow: {
    quiver: { water: 3, moss: 2, noise: 2, fire: 1, sleep: 0 },
    /** Seconds to full draw. Let go before `least` and nothing flies. */
    drawTime: 0.6,
    least: 0.15,
    slow: 11,
    fast: 27,
    gravity: 9.8,
    /** How near a landing must be to put a flame out or light one. */
    splash: 0.95,
    mossRadius: 1.6,
    /** Noise radius: letting go, and landing by kind. */
    twang: 2,
    lands: { water: 3, moss: 1, noise: 9, fire: 10, sleep: 2 },
    rattleTime: 3,
    rattleEvery: 0.75,
    fireTime: 14,
    sleepRadius: 2.2,
    sleepTime: 25,
    /** A nocked fire arrow is a small torch. */
    nockRadius: 5,
    nockPower: 0.8,
  },

  light: {
    /** Size of a cell in the baked light grid. */
    cell: 0.25,
    torchHeight: 1.6,
    torchRadius: 9,
    torchPower: 1.6,
    /** A guard's lantern: how far it reaches. */
    lanternRadius: 7,
    /** Moonlight on open ground, and where it comes from: metres across for each metre up. */
    moon: 0.3,
    moonFrom: { x: 0.7, z: -0.5 },
    handRadius: 7.5,
    handPower: 1.5,
  },

  guard: {
    radius: 0.3,
    patrolSpeed: 1.3,
    /** On their rounds once they know the crown is gone. */
    raisedSpeed: 1.6,
    searchSpeed: 2.0,
    chaseSpeed: 3.9,
    /** They stand and shout before they run, and take a moment to get going. */
    shoutTime: 0.9,
    chaseAccel: 5,
    /** A shut door costs a running guard this long before it even starts to open. */
    fumble: 0.5,
    /** The blow that catches you: step out of reach before it lands and it misses. */
    swingReach: 1.05,
    swingTime: 0.35,
    recoverTime: 0.7,
    /** How far they can grope into the tunnel. */
    tunnelReach: 1.9,
    sightLit: 14,
    /** How far a guard can make you out in total darkness. */
    sightDark: 5.5,
    cone: 110,
    fullCone: 60,
    chaseCone: 160,
    /** Awareness per second at 4 m, in front: noticed in 0.5 s lit, 4 s dark. */
    rateLit: 2,
    rateDark: 0.25,
    crouchFactor: 0.6,
    /** Guards seldom look at another floor. */
    otherFloorFactor: 0.5,
    /** Hanging quite still: a shape in the rafters, easily missed. */
    hangFactor: 0.4,
    /** Someone who watched you go into the leaves still sees you there from this near. */
    leavesNear: 4,
    /** Moving about among leaves. Keep still, and there is nothing to see. */
    bushFactor: 0.12,
    /** How far a shout brings the others. */
    shoutRadius: 34,
    suspiciousAt: 0.35,
    calmAt: 0.2,
    searchAt: 0.65,
    decay: 0.1,
    decayDelay: 1,
    pause: 2,
    searchTime: 15,
    loseTime: 2.5,
    takedownReach: 1.2,
    takedownArc: 120,
  },
};
