"use strict";

(function (global) {
  const WIDTH = 1080;
  const HEIGHT = 1920;
  const FPS = 30;
  const IMAGE_CREDITS_SECONDS = 12;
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

  function normalizeVisual(text) {
    return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
  }

  function classifySceneVisual(segment, project) {
    const sceneText = segment.visualText || normalizeVisual(`${segment.title} ${segment.visual} ${segment.text}`);
    const topic = normalizeVisual(project.topic);
    const rules = [
      ["lighthouse", /\bfarol|lighthouse\b/],
      ["volcano", /\bvolcao|vulcan|lava|erupcao/],
      ["ship", /\bnavio|naufragio|barco|embarcacao|submarino|pirata\b/],
      ["animal", /\b(?:animal|lobo|aguia|coruja|cobra|serpente|baleia|tubarao|golfinho|peixe|dinossauro|cavalo|gato|cao|ave|passaro|inseto)\b/],
      ["pyramid", /\bpiramide|farao|esfinge|egito\b/],
      ["finance", /\bfinancas?|dinheiro|economia|bolsa de valores|acoes|investimento|moeda|banco|lucro|mercado financeiro\b/],
      ["laboratory", /\blaboratorio|microscopio|experimento|cientista|atomos?|moleculas?|dna|celulas?|quimica\b/],
      ["technology", /\btecnologia|computador|robot|inteligencia artificial|circuito|internet|digital|celular|programacao\b/],
      ["books", /\blivro|biblioteca|manuscrito|pergaminho|documento|arquivo|carta antiga\b/],
      ["castle", /\bcastelo|medieval|cavaleiro|fortaleza|reino\b/],
      ["horror", /\bterror|horror|fantasma|assombracao|assombrado|mal assombrado|bruxa|vampiro|zumbi|demonio|monstro\b/],
      ["mystery", /\bmisterio|enigma|segredo|investigacao|detetive|crime|desaparecimento|evidencia|pista\b/],
      ["city", /\bcidade|predio|edificio|rua|urban|metropole|arranha-ceu|centro urbano\b/],
      ["history", /\bcivilizacao|imperio|guerra|batalha|arqueolog|ruinas|templo|antiguidade|mumia\b/],
      ["space", /\blua|estrela|universo|planeta|espaco|galaxia|cosmos|astronauta|marte\b/],
      ["mountain", /\bmontanha|montes|serra|pico\b/],
      ["forest", /\bfloresta|mata|arvores?|selva|bosque|amazon/],
      ["desert", /\bdeserto|dunas?|sahara|saara|oasis\b/],
      ["water", /\bmar|oceano|praia|agua|ondas?|tsunami|geleira|iceberg\b/]
    ];
    const matches = (pattern, text) => pattern.test(text);
    return rules.find(([, pattern]) => matches(pattern, sceneText))?.[0]
      || rules.find(([, pattern]) => matches(pattern, topic))?.[0]
      || "story";
  }

  function drawMountains(context, time, accent) {
    const sun = context.createRadialGradient(530, 670, 20, 530, 670, 350);
    sun.addColorStop(0, `${accent}77`);
    sun.addColorStop(1, `${accent}00`);
    context.fillStyle = sun;
    context.fillRect(0, 330, WIDTH, 750);
    context.fillStyle = "#191922";
    context.beginPath();
    context.moveTo(0, 1100);
    context.lineTo(140, 740);
    context.lineTo(310, 910);
    context.lineTo(485, 560);
    context.lineTo(680, 920);
    context.lineTo(865, 685);
    context.lineTo(1080, 1010);
    context.lineTo(1080, 1350);
    context.lineTo(0, 1350);
    context.closePath();
    context.fill();
    context.fillStyle = "#0e1114";
    context.beginPath();
    context.moveTo(0, 1230);
    context.lineTo(280, 900 + Math.sin(time * 0.2) * 9);
    context.lineTo(475, 1130);
    context.lineTo(735, 820);
    context.lineTo(1080, 1170);
    context.lineTo(1080, 1450);
    context.lineTo(0, 1450);
    context.closePath();
    context.fill();
    context.fillStyle = `${accent}88`;
    context.beginPath();
    context.moveTo(485, 560);
    context.lineTo(425, 680);
    context.lineTo(490, 655);
    context.lineTo(535, 720);
    context.lineTo(570, 700);
    context.closePath();
    context.fill();
  }

  function drawPyramids(context, time, accent) {
    context.fillStyle = "#272015";
    context.beginPath();
    context.moveTo(80, 1160);
    context.lineTo(410, 635);
    context.lineTo(730, 1160);
    context.closePath();
    context.fill();
    context.fillStyle = "#39301b";
    context.beginPath();
    context.moveTo(410, 635);
    context.lineTo(730, 1160);
    context.lineTo(390, 1085);
    context.closePath();
    context.fill();
    context.fillStyle = "#211b16";
    context.beginPath();
    context.moveTo(530, 1190);
    context.lineTo(815, 760);
    context.lineTo(1080, 1190);
    context.closePath();
    context.fill();
    const sun = context.createRadialGradient(825, 525, 4, 825, 525, 150 + Math.sin(time) * 8);
    sun.addColorStop(0, accent);
    sun.addColorStop(1, `${accent}00`);
    context.fillStyle = sun;
    context.fillRect(600, 300, 450, 450);
  }

  function drawDesert(context, time, accent) {
    const sun = context.createRadialGradient(790, 610, 30, 790, 610, 300);
    sun.addColorStop(0, `${accent}88`);
    sun.addColorStop(1, `${accent}00`);
    context.fillStyle = sun;
    context.fillRect(450, 270, 630, 640);
    context.fillStyle = "#252019";
    context.beginPath();
    context.moveTo(0, 980);
    context.quadraticCurveTo(300, 770, 620, 960);
    context.quadraticCurveTo(860, 1100, 1080, 865);
    context.lineTo(1080, 1400);
    context.lineTo(0, 1400);
    context.closePath();
    context.fill();
    context.fillStyle = "#151513";
    context.beginPath();
    context.moveTo(0, 1150);
    context.quadraticCurveTo(370, 920, 680, 1120);
    context.quadraticCurveTo(860, 1240, 1080, 1040);
    context.lineTo(1080, 1450);
    context.lineTo(0, 1450);
    context.closePath();
    context.fill();
    for (let index = 0; index < 14; index += 1) {
      const x = (index * 173 + time * 12) % WIDTH;
      const y = 520 + (index * 97 % 530);
      context.globalAlpha = 0.1 + (index % 3) * 0.05;
      context.fillStyle = accent;
      context.fillRect(x, y, 35 + index % 4 * 13, 2);
    }
    context.globalAlpha = 1;
  }

  function drawLaboratory(context, time, accent) {
    context.strokeStyle = `${accent}77`;
    context.lineWidth = 6;
    context.beginPath();
    context.moveTo(190, 900);
    context.lineTo(350, 710);
    context.lineTo(530, 855);
    context.lineTo(725, 615);
    context.lineTo(905, 820);
    context.stroke();
    for (let index = 0; index < 5; index += 1) {
      const x = 190 + index * 190;
      const y = 880 - (index % 2) * 110 + Math.sin(time * 0.35 + index) * 10;
      context.beginPath();
      context.arc(x, y, 13 + index % 3 * 5, 0, Math.PI * 2);
      context.fillStyle = index % 2 ? accent : "#e5d9bb";
      context.fill();
    }
    context.fillStyle = "#111319";
    context.fillRect(125, 1110, 830, 28);
    for (let index = 0; index < 4; index += 1) {
      const x = 215 + index * 195;
      context.strokeStyle = "#b9d8d044";
      context.lineWidth = 9;
      context.beginPath();
      context.moveTo(x, 790);
      context.lineTo(x, 1015);
      context.quadraticCurveTo(x, 1070, x + 36, 1070);
      context.quadraticCurveTo(x + 72, 1070, x + 72, 1015);
      context.lineTo(x + 72, 790);
      context.stroke();
      context.fillStyle = `${accent}77`;
      context.fillRect(x + 7, 930 + Math.sin(time + index) * 12, 58, 112);
    }
  }

  function drawFinance(context, time, accent) {
    context.strokeStyle = `${accent}33`;
    context.lineWidth = 2;
    for (let index = 0; index < 6; index += 1) {
      const y = 610 + index * 100;
      context.beginPath();
      context.moveTo(105, y);
      context.lineTo(975, y);
      context.stroke();
    }
    const values = [220, 330, 275, 495, 435, 650, 540, 770];
    values.forEach((value, index) => {
      const x = 135 + index * 116;
      const barHeight = value * (0.96 + Math.sin(time * 0.45 + index) * 0.04);
      context.fillStyle = index === values.length - 1 ? `${accent}cc` : `${accent}44`;
      roundedRect(context, x, 1110 - barHeight, 61, barHeight, 10);
      context.fill();
    });
    context.strokeStyle = "#efe8d488";
    context.lineWidth = 12;
    context.beginPath();
    context.moveTo(148, 815);
    context.lineTo(360, 750);
    context.lineTo(470, 815);
    context.lineTo(670, 654);
    context.lineTo(797, 700);
    context.lineTo(934, 530);
    context.stroke();
  }

  function drawTechnology(context, time, accent) {
    context.strokeStyle = `${accent}88`;
    context.lineWidth = 5;
    for (let index = 0; index < 9; index += 1) {
      const y = 480 + index * 85;
      const direction = index % 2 ? 1 : -1;
      context.beginPath();
      context.moveTo(direction > 0 ? 0 : WIDTH, y);
      context.lineTo(170 + index * 24, y);
      context.lineTo(285 + index * 18, y + direction * 82);
      context.lineTo(direction > 0 ? WIDTH : 0, y + direction * 82);
      context.stroke();
      context.beginPath();
      context.arc(170 + index * 24, y, 7, 0, Math.PI * 2);
      context.fillStyle = accent;
      context.fill();
    }
    const pulse = 0.55 + Math.sin(time * 2) * 0.16;
    context.globalAlpha = pulse;
    context.strokeStyle = accent;
    context.lineWidth = 7;
    roundedRect(context, 325, 605, 430, 420, 45);
    context.stroke();
    context.fillStyle = `${accent}22`;
    roundedRect(context, 325, 605, 430, 420, 45);
    context.fill();
    context.globalAlpha = 1;
    context.fillStyle = "#f3f0f3";
    context.font = "700 74px 'Space Grotesk', sans-serif";
    context.textAlign = "center";
    context.fillText("AI", 540, 855);
    context.textAlign = "left";
  }

  function drawBooks(context, time, accent) {
    context.fillStyle = "#111015";
    context.fillRect(90, 1120, 900, 26);
    for (let index = 0; index < 9; index += 1) {
      const width = 64 + (index * 23 % 31);
      const height = 300 + (index * 79 % 170);
      const x = 130 + index * 92;
      context.fillStyle = index % 2 ? "#201a1b" : "#28221a";
      roundedRect(context, x, 1110 - height, width, height, 7);
      context.fill();
      context.fillStyle = `${accent}${index % 3 === 0 ? "99" : "55"}`;
      context.fillRect(x + 7, 1110 - height + 12, 4, height - 24);
      context.fillStyle = "#d8d0b766";
      context.fillRect(x + 18, 1110 - height + 50, width - 28, 3);
    }
    const glow = context.createRadialGradient(550, 900, 10, 550, 900, 420);
    glow.addColorStop(0, `${accent}33`);
    glow.addColorStop(1, `${accent}00`);
    context.fillStyle = glow;
    context.fillRect(130, 570, 840, 620);
  }

  function drawCastle(context, time, accent) {
    context.fillStyle = "#15151d";
    context.fillRect(205, 810, 670, 310);
    context.fillRect(260, 600, 110, 510);
    context.fillRect(710, 560, 110, 550);
    context.beginPath();
    context.moveTo(240, 600);
    context.lineTo(315, 480 + Math.sin(time) * 6);
    context.lineTo(390, 600);
    context.moveTo(685, 560);
    context.lineTo(765, 430 + Math.sin(time + 1) * 6);
    context.lineTo(840, 560);
    context.fill();
    context.fillStyle = `${accent}99`;
    context.beginPath();
    context.moveTo(765, 440);
    context.lineTo(905, 500);
    context.lineTo(765, 548);
    context.closePath();
    context.fill();
    context.fillStyle = "#08090d";
    roundedRect(context, 465, 825, 150, 285, 70);
    context.fill();
  }

  function drawRuins(context, time, accent) {
    context.fillStyle = "#17161a";
    context.fillRect(150, 780, 780, 52);
    for (let index = 0; index < 6; index += 1) {
      const x = 200 + index * 138;
      const top = 630 + (index % 3) * 36;
      context.fillRect(x, top, 54, 405);
      context.beginPath();
      context.ellipse(x + 27, top, 32, 18, 0, Math.PI, Math.PI * 2);
      context.fill();
    }
    context.fillRect(115, 1110, 850, 48);
    context.fillStyle = `${accent}38`;
    context.fillRect(150, 742, 780, 3);
    const light = context.createRadialGradient(540, 640, 15, 540, 640, 430);
    light.addColorStop(0, `${accent}44`);
    light.addColorStop(1, `${accent}00`);
    context.fillStyle = light;
    context.fillRect(100, 300, 880, 800);
    context.globalAlpha = 0.18;
    context.fillStyle = accent;
    for (let index = 0; index < 22; index += 1) {
      const x = 130 + (index * 157 % 830);
      const y = 850 + (index * 91 % 280);
      context.fillRect(x, y, 25 + index % 4 * 11, 12 + index % 3 * 9);
    }
    context.globalAlpha = 1;
  }

  function drawMystery(context, time, accent) {
    const glow = context.createRadialGradient(550, 860, 30, 550, 860, 490);
    glow.addColorStop(0, `${accent}55`);
    glow.addColorStop(1, `${accent}00`);
    context.fillStyle = glow;
    context.fillRect(90, 350, 900, 1030);
    context.fillStyle = "#0b0c11";
    roundedRect(context, 330, 465, 420, 710, 12);
    context.fill();
    const opening = context.createLinearGradient(375, 700, 700, 700);
    opening.addColorStop(0, "#020307");
    opening.addColorStop(0.7, `${accent}66`);
    opening.addColorStop(1, "#080910");
    context.fillStyle = opening;
    context.fillRect(375, 510, 300, 610);
    context.strokeStyle = "#d9d4df33";
    context.lineWidth = 9;
    context.strokeRect(330, 465, 420, 710);
    context.fillStyle = accent;
    context.beginPath();
    context.arc(710, 840 + Math.sin(time) * 4, 12, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = `${accent}99`;
    context.lineWidth = 8;
    context.beginPath();
    context.moveTo(500, 1400);
    context.lineTo(470, 1345);
    context.lineTo(530, 1345);
    context.closePath();
    context.stroke();
    context.beginPath();
    context.moveTo(620, 1530);
    context.lineTo(590, 1475);
    context.lineTo(650, 1475);
    context.closePath();
    context.stroke();
  }

  function drawHauntedHouse(context, time, accent) {
    const moon = context.createRadialGradient(780, 500, 20, 780, 500, 280);
    moon.addColorStop(0, `${accent}77`);
    moon.addColorStop(1, `${accent}00`);
    context.fillStyle = moon;
    context.fillRect(470, 190, 610, 610);
    context.fillStyle = "#d8d1cc";
    context.beginPath();
    context.arc(795, 465, 92, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#101116";
    context.beginPath();
    context.moveTo(120, 1100);
    context.lineTo(120, 770);
    context.lineTo(330, 585);
    context.lineTo(540, 770);
    context.lineTo(540, 1100);
    context.lineTo(710, 1100);
    context.lineTo(710, 700);
    context.lineTo(860, 520 + Math.sin(time) * 6);
    context.lineTo(1010, 700);
    context.lineTo(1010, 1100);
    context.closePath();
    context.fill();
    context.fillStyle = `${accent}bb`;
    context.fillRect(245, 822, 55, 86);
    context.fillRect(770, 790, 52, 94);
    context.fillStyle = "#06070a";
    context.fillRect(415, 870, 70, 230);
    context.globalAlpha = 0.28;
    context.fillStyle = "#d9d4df";
    for (let index = 0; index < 6; index += 1) {
      const x = 420 + index * 75 + Math.sin(time * 0.3 + index) * 12;
      context.beginPath();
      context.ellipse(x, 530 - index * 18, 35 + index * 7, 45 + index * 9, 0, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawVolcano(context, time, accent) {
    context.fillStyle = "#171319";
    context.beginPath();
    context.moveTo(90, 1250);
    context.lineTo(460, 620);
    context.lineTo(550, 705);
    context.lineTo(650, 600);
    context.lineTo(1010, 1250);
    context.closePath();
    context.fill();
    const lava = context.createLinearGradient(0, 610, 0, 1150);
    lava.addColorStop(0, `${accent}cc`);
    lava.addColorStop(0.5, "#d46a3288");
    lava.addColorStop(1, "#d46a3200");
    context.strokeStyle = lava;
    context.lineWidth = 25;
    context.beginPath();
    context.moveTo(555, 690);
    context.bezierCurveTo(470, 790, 710, 910, 600, 1030);
    context.stroke();
    context.fillStyle = `${accent}88`;
    context.beginPath();
    context.ellipse(550, 612, 115, 34, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#ddd5df";
    for (let index = 0; index < 18; index += 1) {
      const x = 470 + (index * 67 % 180) + Math.sin(time + index) * 20;
      const y = 500 - index * 23;
      context.globalAlpha = 0.34 - index * 0.012;
      context.beginPath();
      context.arc(x, y, 18 + index * 2, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawShip(context, time, accent) {
    context.fillStyle = `${accent}22`;
    context.beginPath();
    context.moveTo(140, 950);
    context.lineTo(940, 950);
    context.lineTo(810, 1110);
    context.lineTo(330, 1110);
    context.closePath();
    context.fill();
    context.fillStyle = "#11151a";
    context.beginPath();
    context.moveTo(115, 1030);
    context.lineTo(970, 1030);
    context.lineTo(835, 1205);
    context.lineTo(310, 1205);
    context.closePath();
    context.fill();
    context.fillStyle = "#191b20";
    context.fillRect(440, 780, 295, 250);
    context.fillStyle = `${accent}bb`;
    context.beginPath();
    context.moveTo(560, 780);
    context.lineTo(560 + Math.sin(time * 0.35) * 28, 610);
    context.lineTo(710, 780);
    context.closePath();
    context.fill();
    context.strokeStyle = `${accent}44`;
    context.lineWidth = 5;
    for (let index = 0; index < 5; index += 1) {
      const y = 1290 + index * 55;
      context.beginPath();
      context.moveTo(100, y + Math.sin(time + index) * 12);
      context.bezierCurveTo(320, y - 25, 690, y + 24, 980, y);
      context.stroke();
    }
  }

  function drawAnimal(context, time, accent, visualText) {
    if (/\b(baleia|tubarao|golfinho|peixe)\b/.test(visualText)) {
      context.fillStyle = "#111921";
      context.beginPath();
      context.ellipse(530, 900, 290, 130, 0, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.moveTo(800, 900);
      context.lineTo(1000, 755 + Math.sin(time) * 8);
      context.lineTo(960, 920);
      context.lineTo(1000, 1060 + Math.sin(time) * 8);
      context.closePath();
      context.fill();
      context.beginPath();
      context.moveTo(500, 1010);
      context.lineTo(580, 1190);
      context.lineTo(670, 990);
      context.closePath();
      context.fill();
      context.fillStyle = accent;
      context.beginPath();
      context.arc(340, 870, 10, 0, Math.PI * 2);
      context.fill();
      return;
    }
    if (/\b(aguia|coruja|ave|passaro)\b/.test(visualText)) {
      context.fillStyle = "#111217";
      context.beginPath();
      context.moveTo(540, 860);
      context.bezierCurveTo(340, 640, 200, 720, 140, 540);
      context.bezierCurveTo(350, 570, 405, 695, 540, 770);
      context.bezierCurveTo(675, 695, 730, 570, 940, 540);
      context.bezierCurveTo(880, 720, 740, 640, 540, 860);
      context.fill();
      context.beginPath();
      context.ellipse(540, 875, 72, 185, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = accent;
      context.beginPath();
      context.moveTo(520, 760);
      context.lineTo(540, 715);
      context.lineTo(560, 760);
      context.closePath();
      context.fill();
      return;
    }
    const x = 540 + Math.sin(time * 0.22) * 24;
    const y = 890 + Math.sin(time * 0.8) * 7;
    if (/\b(cobra|serpente|snake)\b/.test(visualText)) {
      context.strokeStyle = "#171416";
      context.lineWidth = 86;
      context.lineCap = "round";
      context.beginPath();
      context.moveTo(250, 1110);
      context.bezierCurveTo(420, 850, 620, 1120, 760, 870);
      context.bezierCurveTo(845, 740, 670, 690, 590, 790);
      context.stroke();
      context.beginPath();
      context.arc(590, 770, 34, 0, Math.PI * 2);
      context.fillStyle = accent;
      context.fill();
      return;
    }
    context.fillStyle = "#111217";
    context.beginPath();
    context.ellipse(x, y, 230, 120, 0, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.ellipse(x + 150, y - 90, 105, 145, -0.3, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.moveTo(x + 85, y - 190);
    context.lineTo(x + 160, y - 310);
    context.lineTo(x + 210, y - 170);
    context.closePath();
    context.moveTo(x + 205, y - 175);
    context.lineTo(x + 278, y - 285);
    context.lineTo(x + 292, y - 137);
    context.closePath();
    context.fill();
    context.fillStyle = accent;
    context.beginPath();
    context.arc(x + 185, y - 106, 11, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = "#101116";
    context.lineWidth = 34;
    context.beginPath();
    context.moveTo(x - 160, y + 35);
    context.lineTo(x - 174, y + 180);
    context.moveTo(x + 20, y + 60);
    context.lineTo(x + 20, y + 187);
    context.stroke();
  }

  function drawImageCover(context, image, time) {
    const imageWidth = image.naturalWidth || image.width;
    const imageHeight = image.naturalHeight || image.height;
    const scale = Math.max(WIDTH / imageWidth, HEIGHT / imageHeight) * (1.04 + Math.sin(time * 0.12) * 0.012);
    const width = imageWidth * scale;
    const height = imageHeight * scale;
    context.drawImage(image, (WIDTH - width) / 2, (HEIGHT - height) / 2, width, height);
  }

  function drawVisual(context, segment, time) {
    if (!segment.sceneImage) {
      throw new Error("Uma imagem da cena não foi carregada. Tente gerar o projeto novamente.");
    }
    drawImageCover(context, segment.sceneImage, time);
    const photoShade = context.createLinearGradient(0, 0, 0, HEIGHT);
    photoShade.addColorStop(0, "rgba(5,6,9,.42)");
    photoShade.addColorStop(0.35, "rgba(5,6,9,.08)");
    photoShade.addColorStop(0.7, "rgba(5,6,9,.28)");
    photoShade.addColorStop(1, "rgba(5,6,9,.68)");
    context.fillStyle = photoShade;
    context.fillRect(0, 0, WIDTH, HEIGHT);
  }

  function drawProceduralVisual(context, segment, project, time, accent, palette) {
    const sceneType = segment.visualType || classifySceneVisual(segment, project);
    const glow = context.createRadialGradient(550 + Math.sin(time * 0.16) * 100, 670, 20, 550, 720, 1050);
    glow.addColorStop(0, palette[1]);
    glow.addColorStop(1, palette[0]);
    context.fillStyle = glow;
    context.fillRect(0, 0, WIDTH, HEIGHT);

    context.save();
    context.translate(Math.sin(time * 0.12) * 12, Math.cos(time * 0.1) * 10);
    if (sceneType === "lighthouse") drawLighthouse(context, time, accent);
    else if (sceneType === "forest") drawTrees(context, time, accent);
    else if (sceneType === "city") drawCity(context, time);
    else if (sceneType === "mountain") drawMountains(context, time, accent);
    else if (sceneType === "pyramid") drawPyramids(context, time, accent);
    else if (sceneType === "desert") drawDesert(context, time, accent);
    else if (sceneType === "laboratory") drawLaboratory(context, time, accent);
    else if (sceneType === "finance") drawFinance(context, time, accent);
    else if (sceneType === "technology") drawTechnology(context, time, accent);
    else if (sceneType === "books") drawBooks(context, time, accent);
    else if (sceneType === "history") drawRuins(context, time, accent);
    else if (sceneType === "castle") drawCastle(context, time, accent);
    else if (sceneType === "mystery") drawMystery(context, time, accent);
    else if (sceneType === "horror") drawHauntedHouse(context, time, accent);
    else if (sceneType === "volcano") drawVolcano(context, time, accent);
    else if (sceneType === "ship") drawShip(context, time, accent);
    else if (sceneType === "animal") drawAnimal(context, time, accent, segment.visualText || normalizeVisual(`${segment.title} ${segment.visual} ${segment.text}`));
    else if (sceneType === "water") {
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
      const celestial = sceneType === "space";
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
      }
    context.globalAlpha = 1;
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

  function drawImageCredits(context, project, accent, palette) {
    const background = context.createLinearGradient(0, 0, WIDTH, HEIGHT);
    background.addColorStop(0, palette[0]);
    background.addColorStop(1, palette[1]);
    context.fillStyle = background;
    context.fillRect(0, 0, WIDTH, HEIGHT);

    context.fillStyle = accent;
    context.font = "700 36px 'DM Sans', sans-serif";
    context.textAlign = "center";
    context.fillText("CRÉDITOS DAS IMAGENS", WIDTH / 2, 300);
    const credits = project.imageCredits || [];
    const hasGeneratedImages = credits.some((credit) => credit.source === "gemini");
    const hasCommonsImages = credits.some((credit) => credit.source === "commons");
    const hasGenericImages = credits.some((credit) => credit.source === "fallback");
    const subtitle = [
      hasCommonsImages && "Wikimedia Commons",
      hasGeneratedImages && "imagens geradas por IA com Google Gemini",
      hasGenericImages && "ilustrações genéricas do Noir Studio"
    ].filter(Boolean).join(" · ");
    context.fillStyle = "#f4f1f5";
    context.font = "400 24px 'DM Sans', sans-serif";
    context.fillText(subtitle, WIDTH / 2, 348);
    context.textAlign = "left";

    const rowHeight = Math.min(260, Math.floor(1150 / Math.max(credits.length, 1)));
    credits.forEach((credit, index) => {
      const top = 430 + index * rowHeight;
      context.fillStyle = accent;
      context.font = "600 20px 'DM Sans', sans-serif";
      const sourceLabel = credit.source === "gemini" ? " · IMAGEM GERADA POR IA" : "";
      const label = credit.source === "fallback" ? " · ILUSTRAÇÃO GENÉRICA" : sourceLabel;
      context.fillText(`CENA ${String(index + 1).padStart(2, "0")} · ${credit.sceneTitle}${label}`, 76, top, 920);
      context.fillStyle = "#f4f1f5";
      context.font = "600 28px 'Space Grotesk', sans-serif";
      wrapLines(context, credit.title, 920, 2).forEach((line, lineIndex) =>
        context.fillText(line, 76, top + 42 + lineIndex * 34)
      );
      context.fillStyle = "rgba(238,234,242,.82)";
      context.font = "400 22px 'DM Sans', sans-serif";
      if (credit.source === "gemini") {
        context.fillText("Gerada por Google Gemini · conteúdo sintético", 76, top + 115, 920);
        context.fillText("Inclui marca d'água SynthID", 76, top + 146, 920);
      } else if (credit.source === "fallback") {
        context.fillText("Arte abstrata criada localmente pelo Noir Studio", 76, top + 115, 920);
        context.fillText("Imagem ilustrativa; não representa a cena específica", 76, top + 146, 920);
      } else {
        context.fillText(`Autor: ${credit.creator} · Licença: ${credit.license}`, 76, top + 115, 920);
        context.fillStyle = "rgba(238,234,242,.72)";
        context.font = "400 18px 'DM Sans', sans-serif";
        wrapLines(context, credit.licenseUrl || "Licença aberta conforme a página da imagem", 920, 1).forEach((line, lineIndex) =>
          context.fillText(line, 76, top + 146 + lineIndex * 23)
        );
        wrapLines(context, credit.sourceUrl, 920, 2).forEach((line, lineIndex) =>
          context.fillText(line, 76, top + 174 + lineIndex * 23)
        );
      }
      if (index < credits.length - 1) {
        context.fillStyle = "rgba(255,255,255,.14)";
        context.fillRect(76, top + rowHeight - 14, WIDTH - 152, 1);
      }
    });
    context.textAlign = "left";
  }

  function drawFrame(context, project, timeline, cues, elapsed, videoDuration, speechDuration) {
    const palette = COLORS[project.style] || COLORS["Cinema sombrio"];
    const accent = palette[2];
    if (elapsed >= speechDuration && project.imageCredits?.length) {
      drawImageCredits(context, project, accent, palette);
      return;
    }
    const segment = timeline.find((item) => elapsed >= item.start && elapsed < item.end) || timeline[timeline.length - 1];
    drawVisual(context, segment, elapsed);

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

  async function render(project, audioBase64, sceneImages, onProgress) {
    const format = recorderFormat();
    const narrationSegments = project.narrationSegments;
    if (!Array.isArray(narrationSegments) || narrationSegments.length < 2) {
      throw new Error("O projeto não tem narração suficiente para renderizar.");
    }
    if (!Array.isArray(sceneImages) || sceneImages.length !== project.scenes.length ||
        sceneImages.some((asset) => !asset?.image)) {
      throw new Error("O vídeo precisa de uma imagem para cada cena.");
    }
    if (!Array.isArray(project.imageCredits) || project.imageCredits.length !== sceneImages.length) {
      throw new Error("O vídeo precisa incluir os créditos de todas as imagens.");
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
      const videoDuration = Math.max(project.durationSeconds, Math.ceil(voiceBuffer.duration) + IMAGE_CREDITS_SECONDS);
      const timeline = makeTimeline(narrationSegments, voiceBuffer.duration);
      let sceneIndex = 0;
      timeline.forEach((segment) => {
        const imageIndex = segment.kind === "hook" ? 0 : sceneIndex++;
        segment.sceneImage = sceneImages[imageIndex]?.image;
      });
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

  global.ShortVideoRenderer = { recorderFormat, render, classifySceneVisual };
})(window);
