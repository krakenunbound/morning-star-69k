// One local receiver per player. Nothing is generated or streamed during play.
export function receiver(ctx, buffers, buses) {
  const high = ctx.createBiquadFilter(),
    low = ctx.createBiquadFilter();
  high.type = "highpass";
  high.frequency.value = 285;
  low.type = "lowpass";
  low.frequency.value = 3250;
  high.connect(low).connect(buses.Radio);
  const traffic = ctx.createGain();
  traffic.connect(buses.Ambience);
  const active = new Set(),
    reported = new Set();
  let running = false,
    busyUntil = 0,
    timer,
    index = Math.floor(Math.random() * 4);
  let pending = [],
    game;
  function sample(id, output, level, start, offset = 0, length) {
    const buffer = buffers.get("radio-" + id);
    if (!buffer) return 0;
    const duration = Math.min(
      length ?? buffer.duration,
      buffer.duration - offset,
    );
    const source = ctx.createBufferSource(),
      gain = ctx.createGain();
    source.buffer = buffer;
    const fade = Math.min(0.015, duration / 4);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(level, start + fade);
    gain.gain.setValueAtTime(level, start + duration - fade);
    gain.gain.linearRampToValueAtTime(0, start + duration);
    source.connect(gain).connect(output);
    active.add(source);
    source.onended = () => {
      active.delete(source);
      source.disconnect();
      gain.disconnect();
    };
    source.start(start, offset, duration);
    return duration;
  }
  function background(start) {
    if (!running) return;
    const id = index;
    index = (index + 1) % 4;
    const length = sample(
      "traffic" + (id + 1),
      traffic,
      [0.43, 0.68, 0.51, 0.4][id],
      start,
    );
    // Schedule ahead on the audio clock so the loop isn't tied to frame rate.
    if (length)
      timer = setTimeout(
        () => background(start + length),
        Math.max(0, (start + length - ctx.currentTime - 1) * 1000),
      );
  }
  function pump() {
    if (!running) return;
    const now = ctx.currentTime;
    if (now < busyUntil) {
      clearTimeout(pumpTimer);
      pumpTimer = setTimeout(pump, (busyUntil - now) * 1000 + 20);
      return;
    }
    while (pending.length) {
      const { id, valid } = pending.shift();
      if (!valid(game)) continue;
      let at = now + 0.04;
      if (id === "intercept") {
        at += sample(id, traffic, 0.048, at);
      } else {
        // Use only the actual switch transient from each supplied recording.
        const keyOn =
          Math.random() < 0.5
            ? ["key2", 0.065, 0.12, 0.34]
            : ["key4", 0.115, 0.03, 0.44];
        const keyOff =
          Math.random() < 0.5
            ? ["key1", 0.12, 0.19, 0.26]
            : ["key3", 0.106, 1.63, 0.32];
        const click = ([key, level, offset, duration]) =>
          sample(key, high, level, at, offset, duration);
        at += click(keyOn) - 0.035;
        at += sample(id + (Math.random() < 0.5 ? 1 : 2), high, 0.43, at);
        at += click(keyOff);
        traffic.gain.cancelScheduledValues(now);
        traffic.gain.setTargetAtTime(0.32, now, 0.05);
        traffic.gain.setTargetAtTime(1, at, 0.22);
      }
      busyUntil = at + 1.1;
      if (pending.length) pump();
      return;
    }
  }
  let pumpTimer;
  function cue(id, valid) {
    if (reported.has(id)) return;
    reported.add(id);
    pending.push({ id, valid });
  }
  function stop(reset = false) {
    running = false;
    clearTimeout(timer);
    clearTimeout(pumpTimer);
    pending = [];
    busyUntil = 0;
    for (const node of active) node.stop();
    active.clear();
    traffic.gain.cancelScheduledValues(ctx.currentTime);
    traffic.gain.value = 1;
    if (reset) reported.clear();
  }
  function update(prev, next) {
    game = next;
    if (game.winner !== null) {
      stop();
      return;
    }
    if (!running) {
      running = true;
      background(ctx.currentTime + 0.04);
      if (game.log.length === 1) busyUntil = ctx.currentTime + 1.3;
    }
    if (game.round === 1) {
      if (game.turn === 0 && game.log.length === 1)
        cue("human-order", (g) => g.round === 1 && g.turn === 0);
      if (game.turn === 1) cue("ork-order", (g) => g.round === 1);
    }
    for (const [team, name] of ["human", "ork"].entries()) {
      if (
        prev &&
        game.control.some(
          (owner, i) => owner === team && prev.control[i] !== team,
        )
      )
        cue(name + "-held", (g) => g.control.includes(team));
    }
    if (prev?.round === 1 && game.round === 2)
      cue("intercept", (g) => g.round === 2);
    pump();
  }
  return { update, stop };
}
