/** Every number worth tuning. Distances in metres, times in seconds, angles in degrees. */
export const CONFIG = {
  step: 1 / 60,

  player: {
    radius: 0.3,
    crouchSpeed: 1.9,
    walkSpeed: 3.3,
    runSpeed: 5.2,
    /** How quickly your feet answer: the time to get most of the way to a new speed, setting off and stopping. */
    startTime: 0.085,
    stopTime: 0.06,
    /** The same for your eyes, crouching and standing up. */
    eyeTime: 0.075,
    eyeStand: 1.6,
    eyeCrouch: 0.9,
    lean: 0.45,
    leanTime: 0.16,
    reach: 1.7,
    /** A roll: low, quick and a little loud, then a moment to get up. No faster than running, all told. */
    rollSpeed: 6.2,
    rollTime: 0.42,
    rollRise: 0.18,
    /** From the start of one roll to the next. */
    rollEvery: 1.05,
    /** From within the leaves, how far you can reach to pull someone in, and how long it takes. */
    pullReach: 2.5,
    pullTime: 0.5,
    /** Dragging a body: slow, bent double, both hands full. How far behind you it trails, and when it slips from your grip. */
    dragSpeed: 1.3,
    dragLength: 1.15,
    dragSlip: 2,
  },

  noise: {
    crouch: 1.3,
    roll: 5,
    /** Dragging someone into the leaves. */
    pull: 4,
    /** A body scraping along behind you: how far it carries, and how often in metres. */
    drag: 3,
    strideDrag: 0.8,
    walk: 7,
    run: 14,
    mossFactor: 0.5,
    boardFactor: 1.4,
    grassFactor: 0.7,
    leafFactor: 1.2,
    gravelFactor: 1.5,
    /** Wading, unless you creep. */
    waterFactor: 1.7,
    /** Every noise you make under the chapel's roof carries this much further. */
    echoFactor: 1.6,
    /** The rope creaks as you climb or slide while you hang: how far, and how often in metres. */
    creak: 4.5,
    strideRope: 0.8,
    /** Added for every storey you fall beyond the first. */
    fallFurther: 5,
    /** What the boots from the secret room do to your footsteps. */
    bootFactor: 0.5,
    /** Dropping a floor, standing or crouched; the hook biting a ledge; pushing a false wall. */
    fall: 11,
    fallCrouched: 7,
    hook: 8,
    secret: 4,
    door: 6,
    blow: 20,
    /** The crown chinks when you do not creep, and moss does not help. */
    clinkWalk: 9,
    clinkRun: 16,
    /** Distance covered between footfalls. */
    strideCrouch: 1.15,
    strideWalk: 1.6,
    strideRun: 2.2,
  },

  /** Seconds from one stroke of the great bell to the next. */
  bellStrike: 2.4,

  /** Seconds the pedestal takes to grind up once the crown is off it. Then a guard comes. */
  pedestalTime: 3,

  hook: {
    range: 14,
    /** How near a ledge the throw must pass to catch it. */
    grab: 1.1,
    speed: 9,
    /** Up and down the rope while you hang. Silent. */
    ropeSpeed: 2.2,
    /** Letting yourself down. It is silent. */
    lowerSpeed: 4,
  },
  gravity: 16,

  bow: {
    quiver: { water: 2, moss: 1, noise: 1, fire: 1, sleep: 0 },
    /** Seconds to full draw. Let go before `least` and nothing flies. */
    drawTime: 0.5,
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
    fireTime: 10,
    /** A fire on the floor: how far it reaches, and how bright its heart is. */
    fireRadius: 7,
    firePower: 1.4,
    sleepRadius: 2.2,
    sleepTime: 18,
    /** A nocked fire arrow is a small torch. */
    nockRadius: 3.5,
    nockPower: 0.65,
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
    handRadius: 7,
    handPower: 1.3,
  },

  /** The king's dreams. The light there means nothing: what counts is whether you move while someone looks. */
  dream: {
    /** How far they see, and how wide, in degrees. */
    sight: 24,
    cone: 90,
    /** Slower than this and you are standing still. */
    still: 0.2,
    /** How fast they come to notice you, moving in plain view up close: at the least, and what a walk adds. */
    rate: 0.35,
    rateSpeed: 0.95,
    /** What is left of that at the far end of their sight. */
    far: 0.25,
    /** In front of them and nearer than this, keeping still is no help. */
    close: 2,
    rateClose: 0.9,
    settle: 0.3,
    settleAfter: 0.7,
    stirAt: 0.5,
    /** They bow their heads this long before they turn. */
    warn: 0.9,
    turnSpeed: 2.6,
    walkSpeed: 1.15,
    /** How much faster it all goes once you have the crown. */
    stirred: 1.2,
  },

  /** The First King. He creeps after you, always, and never quite as fast as you creep. */
  king: { speed: 1.5, riseTime: 3.5, turn: 2.2, touch: 0.8, stride: 0.95, shoveTime: 1.3,
    /** Flames nearer to him than this go out. */
    chill: 5 },
  /** The kings' dead. Blind, and they hear better than any guard. */
  dead: {
    /** How much further than a guard they hear. */
    ears: 1.3,
    /** More light than this, and they will not go there. */
    bears: 0.3,
    walkSpeed: 1.1,
    /** To a noise; to a noise at arm's length; out of the light. */
    huntSpeed: 2.7,
    lungeSpeed: 4,
    fleeSpeed: 2.2,
    /** They stop this short of where a noise was, and listen for this long. Keep still. */
    stopShort: 1.25,
    gropeTime: 4,
    /** A noise nearer than this, and they know exactly where. Beyond it they are out by this much for every metre. */
    close: 2.2,
    vague: 0.1,
    vagueMost: 1.4,
    /** What is left of your torch while you run with it. */
    gutters: 0.3,
    touch: 0.72,
    /** How far up they reach. Under any roof, a thief on a rope is within reach; up through a hole they are not. */
    arms: 1.8,
    pause: 2.5,
    stride: 0.7,
    /** How far they hear the stone that the crown stood on. */
    grind: 24,
    /** In the dark with one of them this near, a guard runs for his life, and for this long. */
    fearAt: 5,
    fearTime: 7,
  },

  guard: {
    radius: 0.3,
    /** Metres from one footfall to the next. */
    stride: 0.85,
    strideRun: 1.3,
    patrolSpeed: 1.5,
    /** On their rounds once they know the crown is gone. */
    raisedSpeed: 2.0,
    searchSpeed: 2.7,
    chaseSpeed: 4.3,
    /** They stand and shout before they run, and take a moment to get going. */
    shoutTime: 0.75,
    chaseAccel: 8,
    /** A shut door costs a running guard this long before it even starts to open. */
    fumble: 0.3,
    /** The blow that catches you: step out of reach before it lands and it misses. */
    swingReach: 1.05,
    swingTime: 0.3,
    recoverTime: 0.55,
    /** If they can see you and not reach you, on a roof or a rope, they throw a knife: how long they
     * take to aim, how long before the next, how far they will try, and how fast it flies. */
    aimTime: 1,
    aimAgain: 1.6,
    throwRange: 17,
    knifeSpeed: 17,
    /** How far they can grope into the tunnel. */
    tunnelReach: 1.9,
    sightLit: 20,
    /** How far a guard can make you out in total darkness. */
    sightDark: 6.5,
    cone: 120,
    fullCone: 60,
    chaseCone: 160,
    /** Awareness per second at 4 m, in front: noticed in 0.3 s lit, 2.5 s dark. */
    rateLit: 3.2,
    rateDark: 0.4,
    crouchFactor: 0.7,
    /** Guards seldom look at another floor. */
    otherFloorFactor: 0.75,
    /** Hanging quite still: a shape in the rafters, easily missed. */
    hangFactor: 0.7,
    /** Someone who watched you go into the leaves still sees you there from this near. */
    leavesNear: 5,
    /** Moving about among leaves. Keep still, and there is nothing to see. */
    bushFactor: 0.2,
    /** How far a shout carries in the open. Walls and doors shorten it like any other noise. */
    shoutRadius: 55,
    /** While they see you run, one of them calls out again this often, in seconds. */
    callEvery: 2.5,
    /** Someone this near wonders where a missing guard has got to. */
    missedBy: 40,
    suspiciousAt: 0.25,
    calmAt: 0.12,
    searchAt: 0.55,
    decay: 0.06,
    decayDelay: 1.5,
    pause: 1.6,
    searchTime: 28,
    /** Corners they look into on a search, and how many steps out they go for them. */
    searchSpots: 7,
    searchSteps: 8,
    /** Searching, they poke about in any leaves this near. */
    leavesPoke: 1.7,
    /** Walking their round they look from side to side: how far, in radians, and how fast. */
    gaze: 0.6,
    gazeSpeed: 0.8,
    /** Someone who does not turn up is missed after this long, and one of the others goes to look. */
    missedAfter: 35,
    /** Every fright leaves them all a little sharper for the rest of the night, up to `waryMost` times. */
    waryRate: 0.12,
    waryMost: 4,
    loseTime: 3,
    takedownReach: 1.2,
    takedownArc: 110,
  },
};
