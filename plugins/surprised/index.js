import { reducedMotion } from 'metaroom/reduced-motion.js';
import {
  adjustableExpressions, availableExpressions, CUSTOM_EXPRESSION,
  getActiveExpression, getCustomExpression, setCustomExpression, setExpression
} from '@metaroom/avatar/avatar-expression-state.js';
import { surpriseMode, surpriseWeights } from './face.js';

export { surpriseMode, surpriseWeights } from './face.js';

export const lang = {
  ja_jp: { 'nighthotel.expression.surprised': '驚き' },
  en_us: { 'nighthotel.expression.surprised': 'Surprised' }
};

export default function surprised({ player }) {
  return {
    id: 'surprised',
    lang,
    setup(context) {
      let previous = null;
      let current = {};
      const parts = () => new Set(adjustableExpressions().map(({ id }) => id));
      const native = () => availableExpressions().some(({ id }) => id === 'surprised');
      const mode = () => surpriseMode(parts(), native());
      const ownsCustom = () => previous !== null &&
        Object.entries(current).length > 0 &&
        Object.entries(current).every(([id, weight]) => getCustomExpression()[id] === weight);
      const isActive = () =>
        getActiveExpression() === 'surprised' ||
        (getActiveExpression() === CUSTOM_EXPRESSION && ownsCustom());

      function toggle() {
        if (isActive()) {
          const active = getActiveExpression();
          setExpression(active);
          if (ownsCustom()) setCustomExpression(previous);
          previous = null;
          current = {};
          return;
        }
        if (mode() === 'native') {
          setExpression('surprised');
          return;
        }
        if (mode() !== 'custom') return;
        previous = getCustomExpression();
        current = surpriseWeights(parts());
        setCustomExpression(current);
        if (getActiveExpression() !== CUSTOM_EXPRESSION) setExpression(CUSTOM_EXPRESSION);
      }

      const breath = () => context.input.controls.run('surpriseBreath');
      const gaze = () => isActive() ? 0.8 : 0;
      context.hooks.on('player:update', () => {
        if (previous !== null && !isActive()) {
          if (ownsCustom()) setCustomExpression(previous);
          previous = null;
          current = {};
        }
      }, { active: () => previous !== null });
      context.hooks.filter('render:rate', (rate) => isActive() ? Math.max(rate, 30) : rate);
      context.hooks.filter('player:pose-context', (pose) => ({
        ...pose,
        anxiousGaze: Math.max(pose.anxiousGaze ?? 0, gaze() * (reducedMotion.matches ? 0.35 : 1))
      }));
      context.hooks.filter('multiplayer:action', (action) => gaze() > (action.hotelGaze ?? 0)
        ? { ...action, hotelGaze: gaze(), hotelGazeTime: Math.round(player.controller.eyes.time * 1000) / 1000 }
        : action);

      // 標準 Expression は標準メニューの項目を使い、パーツ合成時だけ同じ「表情」階層へ追加する。
      context.hooks.filter('player:expression-items', (items) => mode() === 'native'
        ? items.map((item) => item.id === 'surprised'
          ? { ...item, active: isActive(), run: toggle, hold: breath }
          : item)
        : items);
      context.menu.add('expression', () => mode() === 'custom' ? [{
        label: context.t('nighthotel.expression.surprised'),
        icon: 'face-surprise',
        order: 45,
        active: isActive(),
        run: toggle,
        hold: breath
      }] : []);
    }
  };
}
