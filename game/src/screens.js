// Screen state machine: title -> howto -> briefing -> play <-> pause
// -> debrief -> ending | lost. One string holds the screen; the app
// never tracks screens with scattered booleans.

export function createScreens() {
  let current = 'title';
  const listeners = [];

  function set(next) {
    if (current === next) return;
    current = next;
    for (const fn of listeners) fn(next);
  }

  return {
    get current() { return current; },
    set,
    onChange(fn) { listeners.push(fn); },
    is(name) { return current === name; },
    // keyboard flow, called from the app once per step
    advance(input) {
      if (current === 'title' && (input.pressed('Enter') || input.pressed(' '))) set('howto');
      else if (current === 'howto' && input.pressed('Enter')) set('briefing');
      else if (current === 'briefing' && input.pressed('Enter')) set('play');
      else if (current === 'play' && (input.pressed('p') || input.pressed('Escape'))) set('pause');
      else if (current === 'pause' && input.pressed('p')) set('play');
      else if (current === 'pause' && input.pressed('q')) set('title');
      else if ((current === 'debrief' || current === 'ending' || current === 'lost') && input.pressed('Enter')) set('title');
    },
  };
}
