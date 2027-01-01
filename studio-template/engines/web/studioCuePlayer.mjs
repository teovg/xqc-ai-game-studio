// Standalone, dependency-free browser consumer for Studio's studio-cue-1 ZIP.
export const cueEffectMs = 400;
export function showFeedback(element, effect) {
  if (!element) return;
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const frames =
    reduced || effect === 'flash'
      ? [{ filter: 'brightness(1)' }, { filter: 'brightness(1.65)' }, { filter: 'brightness(1)' }]
      : effect === 'shake'
        ? [0, -6, 6, -3, 3, 0].map((x) => ({ translate: x + 'px 0' }))
        : [{ scale: '1' }, { scale: '1.12' }, { scale: '1' }];
  return element.animate(frames, { duration: cueEffectMs, easing: 'ease-out' });
}

export async function loadCue(url) {
  const base = new URL(url, location.href);
  if (base.origin !== location.origin) throw Error('Serve the cue alongside the game.');
  const local = async (path) => {
    const response = await fetch(new URL(path, base), { mode: 'same-origin', redirect: 'error' });
    if (!response.ok) throw Error('Could not load cue data.');
    return response;
  };
  const data = await (await local(base.href)).json();
  if (data.format !== 'studio-cue-1') throw Error('Unknown cue format.');
  const { event, clip } = data;
  let sheet, mix, device, active;
  if (clip) {
    if (!/^media\/[a-f0-9-]{36}\.png$/.test(clip.sheet)) throw Error('Invalid sheet path.');
    sheet = await createImageBitmap(await (await local(clip.sheet)).blob());
  }
  if (event?.mix) {
    const bytes = await (await local('mix.wav')).arrayBuffer();
    mix = await new OfflineAudioContext(1, 1, 24000).decodeAudioData(bytes);
  }
  function draw(canvas, i = 0) {
    if (!clip || !canvas) return;
    const { x, y, width, height } = clip.frames[i];
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sheet, x, y, width, height, 0, 0, width, height);
  }
  function stop() {
    if (!active) return;
    cancelAnimationFrame(active.raf);
    active.animation?.cancel();
    active.voice?.stop();
    active.voice?.disconnect();
    active = undefined;
  }
  function play({ canvas, target, onCue, onEnd } = {}) {
    stop();
    const run = (active = {});
    const offset = event?.atMs ?? 0;
    if (mix) {
      device ??= new AudioContext();
      void device.resume().catch(() => {
        if (active === run) {
          stop();
          onEnd?.();
        }
      });
      const source = (run.voice = device.createBufferSource());
      source.buffer = mix;
      source.connect(device.destination);
      source.start(device.currentTime + offset / 1000);
    }
    const time = () => (device ? device.currentTime * 1000 : performance.now()),
      start = time();
    const total = Math.max(
      clip?.durationMs ?? 0,
      offset + (event?.durationMs ?? 0),
      event?.ui ? offset + cueEffectMs : 0,
    );
    let sent = false,
      last = -1;
    function step() {
      if (active !== run) return;
      const elapsed = Math.max(0, time() - start);
      if (clip) {
        let t = !event && clip.loop ? elapsed % clip.durationMs : elapsed;
        let index = 0;
        while (index < clip.frames.length - 1 && t >= clip.frames[index].durationMs)
          t -= clip.frames[index++].durationMs;
        if (index !== last) {
          draw(canvas, index);
          last = index;
        }
      }
      if (event && !sent && elapsed >= offset) {
        sent = true;
        if (event.ui) run.animation = showFeedback(target, event.ui.effect);
        onCue?.(event);
      }
      if (active !== run) return;
      if (elapsed >= total && (event || !clip?.loop)) {
        stop();
        onEnd?.();
        return;
      }
      run.raf = requestAnimationFrame(step);
    }
    step();
  }
  return {
    data,
    draw,
    play,
    stop,
    dispose() {
      stop();
      sheet?.close();
      void device?.close();
    },
  };
}
