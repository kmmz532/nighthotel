// Walking to the shoji door before using it.
//
// The portal prompt is usable from across the lobby, but the portal itself
// only starts within reach of the door. Triggering it from a distance used
// to rely on the generic auto-approach, which stops short of the door and
// can stall or be cancelled by held movement input, so the transition could
// happen without the visitor ever walking up to the door — and the sliding
// animation then played unseen. This walk is explicit instead: trigger the
// door, walk to the standing point in front of it, and only then start the
// portal (which slides the door open). Manual movement input cancels it.
//
// The walk has a time cap. If something blocks the way (furniture, a
// collider the straight line cannot pass), the cap expires and the caller
// proceeds with the transition anyway instead of leaving the visitor stuck
// walking forever.
//
//   const approach = createDoorApproach({ walkTo, position })
//   approach.start({ target, arrive })  // arrive(timedOut)
//   approach.update(dt)                 // from a movement controller
//   approach.cancel()                   // manual input, posture change, ...

// Seconds allowed for the walk: the expected walking time plus slack,
// never so long that a blocked walk feels like a hang.
export function approachCap(distance, speed = 2.15) {
  return Math.min(7, Math.max(3, distance / speed + 2.5));
}

export function createDoorApproach({ walkTo, position }) {
  let state = null;
  const distanceTo = target => {
    const at = position();
    return Math.hypot(target.x - at.x, target.z - at.z);
  };
  return {
    active: () => Boolean(state),
    start({ target, arrive }) {
      const distance = distanceTo(target);
      if (distance <= 0.05) {
        state = null;
        arrive(false);
        return;
      }
      state = { target, arrive, elapsed: 0, cap: approachCap(distance) };
    },
    cancel() {
      state = null;
    },
    update(dt) {
      if (!state) return false;
      state.elapsed += dt;
      if (walkTo(state.target, dt)) {
        const { arrive } = state;
        state = null;
        arrive(false);
        return true;
      }
      if (state.elapsed >= state.cap) {
        const { arrive } = state;
        state = null;
        arrive(true);
        return true;
      }
      return true;
    }
  };
}
