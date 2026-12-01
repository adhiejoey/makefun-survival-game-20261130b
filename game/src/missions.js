// Missions: the 7-step checklist from first wood to rescue. Each
// mission is a predicate over the survival state; completing one banks
// XP, plays the radio line for it, and advances the story.

export function createMissions(config, onComplete) {
  let doneCount = 0;
  const done = new Set();

  function update(survivalState) {
    for (const m of config.missions) {
      if (done.has(m.id)) continue;
      if (m.check(survivalState)) {
        done.add(m.id);
        doneCount += 1;
        survivalState.xp += config.xpMission;
        if (onComplete) onComplete(m, doneCount);
      }
    }
  }

  function progress() {
    return config.missions.map((m) => ({
      id: m.id, title: m.title, goal: m.goal, done: done.has(m.id),
    }));
  }

  function setDone(count) {
    done.clear();
    for (let i = 0; i < count && i < config.missions.length; i++) done.add(config.missions[i].id);
    doneCount = done.size;
  }

  return {
    update, progress, setDone,
    get doneCount() { return doneCount; },
    get total() { return config.missions.length; },
    get allDone() { return doneCount >= config.missions.length; },
  };
}
