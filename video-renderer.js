"use strict";

(function (global) {
  const WIDTH = 1080;
  const HEIGHT = 1920;
  const FPS = 30;
  const COLORS = {
    "Cinema sombrio": ["#101116", "#29212b", "#c3f261"],
    "Arquivo documental": ["#111515", "#343128", "#d9c98b"],
    "Ilustração noir": ["#111117", "#28243a", "#bcb2ff"]
  };

  function recorderFormat() {
    if (!global.MediaRecorder || !HTMLCanvasElement.prototype.captureStream || !global.AudioContext) {
      throw new Error("Este navegador não oferece os recursos necessários para renderizar o vídeo. Use uma versão recente do Chrome ou Edge.");
    }
    const formats = [
      ["video/webm;codecs=vp9,opus", "webm"],
      ["video/webm;codecs=vp8,opus", "webm"],
      ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "mp4"],
      ["video/mp4", "mp4"]
    ];
    const supported = formats.find(([mime]) => MediaRecorder.isTypeSupported(mime));
    if (!supported) {
      throw new Error("Este navegador não consegue exportar um vídeo compatível. Tente a versão mais recente do Chrome, Edge ou Safari.");
    }
    return { mimeType: supported[0], extension: supported[1] };
  }

  function decodeBase64(value) {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes.buffer;
  }

  function countWords(text) {
    return text.trim().split(/\s+/).filter(Boolean).length;
  }

  function makeTimeline(segments, duration) {
    const totalWords = segments.reduce((total, segment) => total + countWords(segment.text), 0);
    let cursor = 0;
    return segments.map((segment, index) => {
      const segmentDuration = index === segments.length - 1
        ? duration - cursor
        : duration * countWords(segment.text) / totalWords;
      const timing = { ...segment, start: cursor, end: cursor + segmentDuration };
      cursor = timing.end;
      return timing;
    });
  }

  function srtTime(seconds) {
    const milliseconds = Math.max(0, Math.round(seconds * 1000));
    const hours = Math.floor(milliseconds / 3600000);
    const minutes = Math.floor((milliseconds % 3600000) / 60000);
    const wholeSeconds = Math.floor((milliseconds % 60000) / 1000);
    const remainder = milliseconds % 1000;
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(wholeSeconds).padStart(2, "0")},${String(remainder).padStart(3, "0")}`;
  }

  function makeCaptions(timeline) {
    const cues = [];
    timeline.forEach((segment) => {
      const words = segment.text.trim().split(/\s+/).filter(Boolean);
      const total = Math.max(words.length, 1);
      const chunks = [];
      let chunk = [];
      let characters = 0;
      words.forEach((word) => {
        const nextLength = characters + word.length + (chunk.length ? 1 : 0);
        if (chunk.length && (nextLength > 34 || chunk.length >= 7)) {
          chunks.push(chunk);
          chunk = [];
          characters = 0;
        }
        chunk.push(word);
        characters += word.length + (chunk.length > 1 ? 1 : 0);
      });
      if (chunk.length) chunks.push(chunk);
      let wordsBefore = 0;
      chunks.forEach((captionWords) => {
        const start = segment.start + (segment.end - segment.start) * wordsBefore / total;
        wordsBefore += captionWords.length;
        const end = segment.start + (segment.end - segment.start) * wordsBefore / total;
        cues.push({
          start,
          end,
          text: captionWords.join(" ")
        });
      });
    });
    const srt = cues.map((cue, index) =>
      `${index + 1}\n${srtTime(cue.start)} --> ${srtTime(cue.end)}\n${cue.text}`
    ).join("\n\n");
    return { cues, srt: `${srt}\n` };
  }

  function roundedRect(context, x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    context.beginPath();
    context.moveTo(x + r, y);
    context.lineTo(x + width - r, y);
    context.quadraticCurveTo(x + width, y, x + width, y + r);
    context.lineTo(x + width, y + height - r);
    context.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    context.lineTo(x + r, y + height);
    context.quadraticCurveTo(x, y + height, x, y + height - r);
    context.lineTo(x, y + r);
    context.quadraticCurveTo(x, y, x + r, y);
    context.closePath();
  }

  function wrapLines(context, text, maxWidth, maximumLines) {
    const words = text.split(/\s+/).filter(Boolean);
    const lines = [];
    let line = "";
    words.forEach((word) => {
      const candidate = line ? `${line} ${word}` : word;
      if (line && context.measureText(candidate).width > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    });
    if (line) lines.push(line);
    if (lines.length <= maximumLines) return lines;
    const clipped = lines.slice(0, maximumLines);
    clipped[maximumLines - 1] = `${clipped[maximumLines - 1].replace(/[,.!?;:]?$/, "")}...`;
    return clipped;
  }

  function drawTrees(context, time, accent) {
    context.fillStyle = "#080b0b";
    for (let index = 0; index < 12; index += 1) {
      const x = index * 115 - 50;
      const height = 220 + (index * 97 % 230);
      const sway = Math.sin(time * 0.3 + index) * 9;
      context.beginPath();
      context.moveTo(x - 85 + sway, 1040);
      context.lineTo(x + sway, 1040 - height);
      context.lineTo(x + 85 + sway, 1040);
      context.fill();
    }
    context.globalAlpha = 0.24;
    context.fillStyle = accent;
    context.fillRect(0, 1000, WIDTH, 3);
    context.globalAlpha = 1;
  }

  function drawCity(context, time) {
    context.fillStyle = "#0a0a0d";
    for (let index = 0; index < 14; index += 1) {
      const width = 48 + index * 13 % 40;
      const height = 160 + index * 83 % 300;
      const x = index * 86 - 18;
      context.fillRect(x, 1090 - height, width, height + 320);
      context.fillStyle = `rgba(217, 201, 139, ${0.1 + (index % 3) * 0.04})`;
      for (let row = 0; row < Math.floor(height / 42); row += 1) {
        const windowY = 1095 - height + row * 42;
        if (Math.sin(index * 9 + row * 5 + time * 0.2) > 0) {
          context.fillRect(x + 12, windowY, 8, 15);
          context.fillRect(x + 31, windowY, 8, 15);
        }
      }
      context.fillStyle = "#0a0a0d";
    }
  }

  function drawLighthouse(context, time, accent) {
    const beam = context.createLinearGradient(650, 625, 1080, 790);
    beam.addColorStop(0, `${accent}55`);
    beam.addColorStop(1, `${accent}00`);
    context.fillStyle = beam;
    context.beginPath();
    context.moveTo(665, 624);
    context.lineTo(1080, 480 + Math.sin(time * 0.3) * 50);
    context.lineTo(1080, 1050 + Math.sin(time * 0.3) * 50);
    context.closePath();
    context.fill();
    context.fillStyle = "#101014";
    context.beginPath();
    context.moveTo(715, 1080);
    context.lineTo(773, 603);
    context.lineTo(832, 1080);
    context.closePath();
    context.fill();
    context.fillStyle = accent;
    context.fillRect(761, 610, 28, 33);
  }

  function drawVisual(context, segment, project, time, accent, palette) {
    const description = `${segment.visual} ${project.topic}`.toLocaleLowerCase("pt-BR");
    const glow = context.createRadialGradient(550 + Math.sin(time * 0.16) * 100, 670, 20, 550, 720, 1050);
    glow.addColorStop(0, palette[1]);
    glow.addColorStop(1, palette[0]);
    context.fillStyle = glow;
    context.fillRect(0, 0, WIDTH, HEIGHT);

    context.save();
    context.translate(Math.sin(time * 0.12) * 12, Math.cos(time * 0.1) * 10);
    if (/farol|lighthouse/.test(description)) drawLighthouse(context, time, accent);
    else if (/floresta|mata|árvore|selva/.test(description)) drawTrees(context, time, accent);
    else if (/cidade|prédio|edifício|rua|urban/.test(description)) drawCity(context, time);
    else if (/mar|oceano|praia|água|navio|naufrágio/.test(description)) {
      const horizon = 930;
      context.fillStyle = "#0b1115";
      context.beginPath();
      context.moveTo(0, horizon);
      for (let x = 0; x <= WIDTH; x += 24) {
        context.lineTo(x, horizon + Math.sin(x * 0.012 + time * 0.55) * 11 + Math.sin(x * 0.026 - time * 0.3) * 6);
      }
      context.lineTo(WIDTH, HEIGHT);
      context.lineTo(0, HEIGHT);
      context.closePath();
      context.fill();
      context.globalAlpha = 0.16;
      context.strokeStyle = accent;
      for (let row = 0; row < 8; row += 1) {
        context.beginPath();
        const y = horizon + 65 + row * 72;
        context.moveTo(0, y + Math.sin(time + row) * 9);
        context.bezierCurveTo(300, y - 25, 690, y + 30, WIDTH, y - 7);
        context.stroke();
      }
      context.globalAlpha = 1;
    } else {
      const celestial = /lua|estrela|universo|planeta|espaço|galáxia/.test(description);
      context.globalAlpha = 0.85;
      for (let index = 0; index < 28; index += 1) {
        const x = (index * 379 + 130) % WIDTH;
        const y = (index * 613 + 210) % 1260;
        const radius = 2 + index % 5;
        context.beginPath();
        context.arc(x, y + Math.sin(time * 0.3 + index) * 12, radius, 0, Math.PI * 2);
        context.fillStyle = index % 7 === 0 ? accent : "#d9d4df";
        context.fill();
      }
      if (celestial) {
        const x = 700 + Math.sin(time * 0.12) * 30;
        const y = 665 + Math.cos(time * 0.15) * 16;
        const halo = context.createRadialGradient(x, y, 25, x, y, 330);
        halo.addColorStop(0, `${accent}55`);
        halo.addColorStop(1, `${accent}00`);
        context.fillStyle = halo;
        context.fillRect(x - 330, y - 330, 660, 660);
        context.beginPath();
        context.arc(x, y, 105, 0, Math.PI * 2);
        context.fillStyle = "#121319";
        context.fill();
        context.beginPath();
        context.arc(x - 20, y - 18, 92, 0, Math.PI * 2);
        context.fillStyle = `${accent}55`;
        context.fill();
      } else {
        context.strokeStyle = `${accent}22`;
        context.lineWidth = 3;
        for (let ring = 0; ring < 6; ring += 1) {
          context.beginPath();
          context.ellipse(540, 770, 160 + ring * 85 + Math.sin(time * 0.1) * 8, 280 + ring * 90, 0, 0, Math.PI * 2);
          context.stroke();
        }
      }
      context.globalAlpha = 1;
    }
    context.restore();

    const fade = context.createLinearGradient(0, 650, 0, HEIGHT);
    fade.addColorStop(0, "rgba(10,10,13,0)");
    fade.addColorStop(0.55, "rgba(10,10,13,.4)");
    fade.addColorStop(1, "rgba(10,10,13,.96)");
    context.fillStyle = fade;
    context.fillRect(0, 0, WIDTH, HEIGHT);

    context.globalAlpha = 0.11;
    context.fillStyle = accent;
    for (let index = 0; index < 72; index += 1) {
      const x = (index * 197 + time * (8 + index % 5)) % WIDTH;
      const y = (index * 311 + time * (12 + index % 9)) % HEIGHT;
      context.fillRect(x, y, index % 3 === 0 ? 3 : 2, index % 3 === 0 ? 3 : 2);
    }
    context.globalAlpha = 1;

    const vignette = context.createRadialGradient(WIDTH / 2, HEIGHT / 2, 460, WIDTH / 2, HEIGHT / 2, 1250);
    vignette.addColorStop(0, "rgba(0,0,0,0)");
    vignette.addColorStop(1, "rgba(0,0,0,.68)");
    context.fillStyle = vignette;
    context.fillRect(0, 0, WIDTH, HEIGHT);
  }

  function drawFrame(context, project, timeline, cues, elapsed, videoDuration, speechDuration) {
    const palette = COLORS[project.style] || COLORS["Cinema sombrio"];
    const accent = palette[2];
    const segment = timeline.find((item) => elapsed >= item.start && elapsed < item.end) || timeline[timeline.length - 1];
    drawVisual(context, segment, project, elapsed, accent, palette);

    context.fillStyle = "rgba(9,9,12,.55)";
    roundedRect(context, 70, 72, 330, 45, 22);
    context.fill();
    context.fillStyle = accent;
    context.font = "600 19px 'DM Sans', sans-serif";
    context.fillText("NOIR STUDIO  /  YOUTUBE SHORTS", 92, 101);

    context.fillStyle = "rgba(255,255,255,.25)";
    roundedRect(context, 70, 144, WIDTH - 140, 5, 3);
    context.fill();
    context.fillStyle = accent;
    roundedRect(context, 70, 144, (WIDTH - 140) * Math.min(elapsed / videoDuration, 1), 5, 3);
    context.fill();

    context.fillStyle = accent;
    context.font = "700 20px 'DM Sans', sans-serif";
    const kicker = segment.kind === "hook" ? "A HISTÓRIA COMEÇA AGORA" : `CENA ${String(timeline.indexOf(segment)).padStart(2, "0")}`;
    context.fillText(kicker, 76, 325);
    context.fillStyle = "#f4f1f5";
    context.font = "600 57px 'Space Grotesk', sans-serif";
    const titleLines = wrapLines(context, segment.title || project.title, 880, 3);
    titleLines.forEach((line, index) => context.fillText(line, 72, 410 + index * 71));
    context.fillStyle = "rgba(238,234,242,.74)";
    context.font = "400 24px 'DM Sans', sans-serif";
    wrapLines(context, segment.visual, 790, 2).forEach((line, index) =>
      context.fillText(line, 76, 410 + titleLines.length * 71 + 25 + index * 34)
    );

    if (elapsed < speechDuration) {
      const activeCue = cues.find((cue) => elapsed >= cue.start && elapsed < cue.end);
      if (activeCue) {
        const captionLines = wrapLines(context, activeCue.text, 840, 3);
        const boxHeight = Math.max(94, captionLines.length * 52 + 38);
        const boxY = HEIGHT - 330 - boxHeight;
        context.fillStyle = "rgba(7,7,9,.84)";
        roundedRect(context, 70, boxY, WIDTH - 140, boxHeight, 17);
        context.fill();
        context.strokeStyle = `${accent}88`;
        context.lineWidth = 2;
        roundedRect(context, 70, boxY, WIDTH - 140, boxHeight, 17);
        context.stroke();
        context.fillStyle = "#fff";
        context.font = "700 43px 'DM Sans', sans-serif";
        context.textAlign = "center";
        captionLines.forEach((line, index) => context.fillText(line, WIDTH / 2, boxY + 61 + index * 52));
        context.textAlign = "left";
      }
    } else {
      context.textAlign = "center";
      context.fillStyle = accent;
      context.font = "700 23px 'DM Sans', sans-serif";
      context.fillText("SIGA PARA MAIS HISTÓRIAS", WIDTH / 2, HEIGHT - 420);
      context.fillStyle = "#f4f1f5";
      context.font = "600 42px 'Space Grotesk', sans-serif";
      wrapLines(context, project.title, 820, 2).forEach((line, index) =>
        context.fillText(line, WIDTH / 2, HEIGHT - 350 + index * 54)
      );
      context.textAlign = "left";
    }

    const boundary = timeline.slice(1).find((item) => Math.abs(elapsed - item.start) < 0.2);
    if (boundary) {
      const opacity = 0.55 * (1 - Math.abs(elapsed - boundary.start) / 0.2);
      context.fillStyle = `rgba(5,5,7,${Math.max(0, opacity)})`;
      context.fillRect(0, 0, WIDTH, HEIGHT);
    }
  }

  function scheduleMusic(context, destination, startAt, duration, musicStyle) {
    const musicGain = context.createGain();
    musicGain.gain.value = musicStyle === "Documental discreta" ? 0.07 : 0.12;
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = musicStyle === "Cinematográfica dramática" ? 1600 : 1100;
    musicGain.connect(filter);
    filter.connect(destination);

    const progressions = musicStyle === "Documental discreta"
      ? [[146.83, 174.61, 220], [130.81, 164.81, 196], [110, 146.83, 174.61], [130.81, 164.81, 220]]
      : [[110, 164.81, 196], [87.31, 130.81, 174.61], [98, 146.83, 196], [73.42, 110, 164.81]];
    for (let offset = 0, chordIndex = 0; offset < duration; offset += 8, chordIndex += 1) {
      const chord = progressions[chordIndex % progressions.length];
      chord.forEach((frequency, noteIndex) => {
        const oscillator = context.createOscillator();
        const envelope = context.createGain();
        oscillator.type = noteIndex === 0 ? "sine" : "triangle";
        oscillator.frequency.value = frequency;
        oscillator.detune.value = noteIndex === 2 ? 3 : 0;
        envelope.gain.setValueAtTime(0, startAt + offset);
        envelope.gain.linearRampToValueAtTime(noteIndex === 0 ? 0.2 : 0.08, startAt + offset + 2.4);
        envelope.gain.setValueAtTime(noteIndex === 0 ? 0.2 : 0.08, startAt + Math.min(offset + 6.4, duration));
        envelope.gain.linearRampToValueAtTime(0, startAt + Math.min(offset + 8, duration));
        oscillator.connect(envelope);
        envelope.connect(musicGain);
        oscillator.start(startAt + offset);
        oscillator.stop(startAt + Math.min(offset + 8.1, duration + 0.1));
      });
    }

    for (let offset = 4; offset < duration; offset += 8) {
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = 440 + (Math.floor(offset / 8) % 3) * 110;
      envelope.gain.setValueAtTime(0.0001, startAt + offset);
      envelope.gain.exponentialRampToValueAtTime(0.025, startAt + offset + 0.35);
      envelope.gain.exponentialRampToValueAtTime(0.0001, startAt + Math.min(offset + 3, duration));
      oscillator.connect(envelope);
      envelope.connect(musicGain);
      oscillator.start(startAt + offset);
      oscillator.stop(startAt + Math.min(offset + 3.1, duration + 0.1));
    }
  }

  function setProjectTimings(project, timeline, speechDuration, videoDuration) {
    const minutes = (seconds) => {
      const total = Math.round(seconds);
      return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
    };
    const captions = makeCaptions(timeline);
    project.durationSeconds = Math.ceil(videoDuration);
    project.narrationDurationSeconds = Math.ceil(speechDuration);
    project.captions.srt = captions.srt;
    project.captions.cues = captions.cues;
    project.captions.timing = "estimado proporcionalmente à duração do áudio";
    const sceneTimings = timeline.filter((segment) => segment.kind === "scene");
    project.scenes.forEach((scene, index) => {
      if (sceneTimings[index]) scene.time = `${minutes(sceneTimings[index].start)}–${minutes(sceneTimings[index].end)}`;
    });
    return captions.cues;
  }

  async function render(project, audioBase64, onProgress) {
    const format = recorderFormat();
    const narrationSegments = project.narrationSegments;
    if (!Array.isArray(narrationSegments) || narrationSegments.length < 2) {
      throw new Error("O projeto não tem narração suficiente para renderizar.");
    }
    const canvas = document.createElement("canvas");
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("Não foi possível criar o quadro de vídeo neste navegador.");

    const audioContext = new AudioContext();
    let canvasStream;
    let mediaRecorder;
    let animationFrame;
    let progressTimer;
    let voiceSource;
    try {
      await audioContext.resume();
      const voiceBuffer = await audioContext.decodeAudioData(decodeBase64(audioBase64));
      if (!Number.isFinite(voiceBuffer.duration) || voiceBuffer.duration <= 0) {
        throw new Error("O Gemini retornou uma narração vazia.");
      }
      const videoDuration = Math.max(project.durationSeconds, Math.ceil(voiceBuffer.duration));
      const timeline = makeTimeline(narrationSegments, voiceBuffer.duration);
      const cues = setProjectTimings(project, timeline, voiceBuffer.duration, videoDuration);
      canvasStream = canvas.captureStream(FPS);
      const audioDestination = audioContext.createMediaStreamDestination();
      const compressor = audioContext.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.22;
      compressor.connect(audioDestination);

      const voiceGain = audioContext.createGain();
      voiceGain.gain.value = 0.94;
      voiceGain.connect(compressor);
      voiceSource = audioContext.createBufferSource();
      voiceSource.buffer = voiceBuffer;
      voiceSource.connect(voiceGain);

      const startAt = audioContext.currentTime + 0.2;
      scheduleMusic(audioContext, compressor, startAt, videoDuration, project.music);
      const stream = new MediaStream([
        ...canvasStream.getVideoTracks(),
        ...audioDestination.stream.getAudioTracks()
      ]);
      mediaRecorder = new MediaRecorder(stream, {
        mimeType: format.mimeType,
        videoBitsPerSecond: 4_000_000,
        audioBitsPerSecond: 160_000
      });
      const chunks = [];
      const recording = new Promise((resolve, reject) => {
        mediaRecorder.addEventListener("dataavailable", (event) => {
          if (event.data && event.data.size) chunks.push(event.data);
        });
        mediaRecorder.addEventListener("error", () => reject(new Error("O navegador falhou ao codificar o vídeo. Tente novamente.")), { once: true });
        mediaRecorder.addEventListener("stop", () => {
          if (!chunks.length) {
            reject(new Error("O navegador não produziu dados de vídeo."));
            return;
          }
          resolve(new Blob(chunks, { type: format.mimeType }));
        }, { once: true });
      });

      const startedAt = performance.now();
      const paint = () => {
        const elapsed = Math.min(audioContext.currentTime - startAt, videoDuration);
        drawFrame(context, project, timeline, cues, elapsed, videoDuration, voiceBuffer.duration);
        if (elapsed < videoDuration) animationFrame = requestAnimationFrame(paint);
      };
      drawFrame(context, project, timeline, cues, 0, videoDuration, voiceBuffer.duration);
      mediaRecorder.start(1000);
      voiceSource.start(startAt);
      paint();
      onProgress({ percent: 0, elapsed: 0, duration: videoDuration });
      progressTimer = setInterval(() => {
        const elapsed = Math.max(0, audioContext.currentTime - startAt);
        onProgress({
          percent: Math.min(100, Math.floor(elapsed / videoDuration * 100)),
          elapsed,
          duration: videoDuration
        });
        if (elapsed >= videoDuration && mediaRecorder.state === "recording") {
          clearInterval(progressTimer);
          cancelAnimationFrame(animationFrame);
          drawFrame(context, project, timeline, cues, videoDuration, videoDuration, voiceBuffer.duration);
          mediaRecorder.stop();
        }
      }, 100);

      const blob = await recording;
      const elapsedSeconds = Math.round((performance.now() - startedAt) / 1000);
      project.video = {
        mimeType: format.mimeType,
        extension: format.extension,
        width: WIDTH,
        height: HEIGHT,
        frameRate: FPS,
        durationSeconds: videoDuration,
        renderedAt: new Date().toISOString()
      };
      onProgress({ percent: 100, elapsed: elapsedSeconds, duration: videoDuration });
      return { blob, ...format, durationSeconds: videoDuration, speechDurationSeconds: voiceBuffer.duration };
    } catch (error) {
      if (mediaRecorder && mediaRecorder.state === "recording") mediaRecorder.stop();
      throw error;
    } finally {
      clearInterval(progressTimer);
      cancelAnimationFrame(animationFrame);
      if (canvasStream) canvasStream.getTracks().forEach((track) => track.stop());
      if (voiceSource) {
        try {
          voiceSource.stop();
        } catch (error) {
          if (error.name !== "InvalidStateError") throw error;
        }
      }
      await audioContext.close();
    }
  }

  global.ShortVideoRenderer = { recorderFormat, render };
})(window);
