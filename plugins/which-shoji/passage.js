// Going through the inn's entrance: walk up, take hold of the door, slide it open and pass the curtain.
// On the other side the same door slides open for the visitor and closes behind them.
// Neither side snaps the door: entering and leaving both show the sliding motion.
//
//   const passage = createPassage({ walkTo, reach, sound })
//   portal.add({ ..., prepare: passage.leave(entrance, approach, through), finish: passage.arrive(entrance, target) })
//     entrance() returns the door (rooms/which-shoji/entrance.js), or null while it is not built
const REACH_SECONDS = .27, OPEN_SECONDS = .95, ARRIVE_OPEN_SECONDS = .6;

export function createPassage({ walkTo, reach, sound }) {
  let phase = '', time = 0;
  const enter = next => { phase = next; time = 0; };
  return {
    // Keep the frame loop alive during reach/open too; otherwise the door animation never advances in idle rendering.
    walking: () => Boolean(phase),
    leave: (entrance, approach, through) => dt => {
      const door = entrance();
      if (!door) { enter(''); return true; }
      if (!phase) enter('approach');
      time += dt;
      if (phase === 'approach') {
        if (walkTo(approach, dt)) { enter('reach'); reach(door.handle); }
      } else if (phase === 'reach') {
        if (time >= REACH_SECONDS) { enter('open'); door.slide(true); sound(approach); }
      } else if (phase === 'open') {
        if (time >= OPEN_SECONDS) { enter('through'); door.brush(); }
      } else if (walkTo(through, dt)) {
        // 通り抜けたら扉は滑って閉まる（瞬時に閉じない）。
        enter(''); door.slide(false);
        return true;
      }
      return false;
    },
    arrive: (entrance, target) => dt => {
      const door = entrance();
      if (phase !== 'arrive' && phase !== 'arrive-walk') {
        // 帰着側でも扉が滑って開くところから始める。
        enter('arrive');
        if (door) { door.slide(true); sound(target); }
      }
      time += dt;
      if (phase === 'arrive') {
        if (time < ARRIVE_OPEN_SECONDS) return false;
        enter('arrive-walk');
        door?.brush();
      }
      if (!walkTo(target, dt)) return false;
      enter('');
      if (door) { door.slide(false); sound(target); }
      return true;
    }
  };
}
