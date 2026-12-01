// Camera director: a damped third-person chase that stays behind Maya,
// pulls back and widens when she sprints, and shakes briefly when she
// is bitten. Snaps into place on the first frame so staged screenshots
// never catch the lerp ramp.

export function createCamera() {
  let yaw = 0; // orbit around the player; mouse drag orbits
  let trauma = 0;
  let snapped = false;
  let px = 0, py = 0, pz = 0;

  function update(dt, player, sprinting, camera) {
    const targetYaw = player.heading + Math.PI;
    // camera sits behind the player, looking at where she faces
    const dist = sprinting ? 12 : 11;
    const height = sprinting ? 5.4 : 5.0;
    const tx = player.x - Math.sin(player.heading) * dist;
    const tz = player.z - Math.cos(player.heading) * dist;
    const ty = player.y + height;
    if (!snapped) {
      px = tx; py = ty; pz = tz;
      snapped = true;
    } else {
      const k = 1 - Math.exp(-dt * 6);
      px += (tx - px) * k;
      py += (ty - py) * k;
      pz += (tz - pz) * k;
    }
    if (trauma > 0) {
      trauma = Math.max(0, trauma - dt * 1.6);
      const s = trauma * trauma * 0.5;
      px += (Math.random() - 0.5) * s;
      py += (Math.random() - 0.5) * s;
      pz += (Math.random() - 0.5) * s;
    }
    camera.position.set(px, py, pz);
    camera.lookAt(player.x + Math.sin(player.heading) * 2, player.y + 1.4, player.z + Math.cos(player.heading) * 2);
    camera.fov = sprinting ? 62 : 55;
    camera.updateProjectionMatrix();
    yaw = targetYaw;
  }

  function addTrauma(amount) { trauma = Math.min(1, trauma + amount); }
  function reset() { snapped = false; trauma = 0; }

  return { update, addTrauma, reset, get yaw() { return yaw; } };
}
