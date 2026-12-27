const fs = require("fs");
const path = require("path");

function writeWav(filePath, durationSec, sampleFn) {
  const sampleRate = 22050;
  const numSamples = Math.floor(sampleRate * durationSec);
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const sample = Math.max(-1, Math.min(1, sampleFn(t)));
    buf.writeInt16LE(Math.round(sample * 32767), 44 + i * 2);
  }
  fs.writeFileSync(filePath, buf);
}

const rawDir = path.join("android", "app", "src", "main", "res", "raw");
fs.mkdirSync(rawDir, { recursive: true });

function findCustomSound(baseName) {
  for (const ext of ["mp3", "wav", "ogg", "m4a"]) {
    const p = path.join("sounds", `${baseName}.${ext}`);
    if (fs.existsSync(p)) return { src: p, ext };
  }
  return null;
}

// 1. Notification Sound: use user's full-length uploaded file, or generate exact default duration
const customNotif = findCustomSound("sovereign_notif");
if (customNotif) {
  fs.copyFileSync(customNotif.src, path.join(rawDir, `sovereign_notif.${customNotif.ext}`));
  console.log("Bundled custom full-length notification sound:", customNotif.src);
} else {
  writeWav(path.join(rawDir, "sovereign_notif.wav"), 10.0, (t) => {
    const beat = t % 2.0;
    if (beat < 0.35) {
      const env = Math.exp(-beat * 6);
      return 0.78 * env * Math.sin(2 * Math.PI * 660 * beat);
    }
    if (beat >= 0.38 && beat < 1.2) {
      const dt = beat - 0.38;
      const env = Math.exp(-dt * 4);
      return 0.85 * env * (0.7 * Math.sin(2 * Math.PI * 990 * dt) + 0.3 * Math.sin(2 * Math.PI * 1980 * dt));
    }
    return 0;
  });
  console.log("Generated default 10s notification chime.");
}

// 2. Alarm Sound: use user's full-length uploaded file, or generate exact default duration
const customAlarm = findCustomSound("sovereign_alarm");
if (customAlarm) {
  fs.copyFileSync(customAlarm.src, path.join(rawDir, `sovereign_alarm.${customAlarm.ext}`));
  console.log("Bundled custom full-length alarm sound:", customAlarm.src);
} else {
  writeWav(path.join(rawDir, "sovereign_alarm.wav"), 120.0, (t) => {
    const cycle = t % 1.25;
    let freq = 0;
    if (cycle < 0.22) freq = 920;
    else if (cycle >= 0.28 && cycle < 0.50) freq = 1220;
    else if (cycle >= 0.56 && cycle < 0.82) freq = 920;
    if (!freq) return 0;
    const wave = 0.72 * Math.sin(2 * Math.PI * freq * t) + 0.28 * Math.sin(2 * Math.PI * freq * 2 * t);
    return 0.92 * wave;
  });
  console.log("Generated default 120s loud alarm ringtone.");
}

// 3. Inject Android Permissions into AndroidManifest.xml
const manifestPath = path.join("android", "app", "src", "main", "AndroidManifest.xml");
let xml = fs.readFileSync(manifestPath, "utf8");
const perms = [
  "android.permission.POST_NOTIFICATIONS",
  "android.permission.SCHEDULE_EXACT_ALARM",
  "android.permission.USE_EXACT_ALARM",
  "android.permission.USE_FULL_SCREEN_INTENT",
  "android.permission.VIBRATE",
  "android.permission.WAKE_LOCK",
  "android.permission.RECEIVE_BOOT_COMPLETED"
];
let inject = "";
for (const perm of perms) {
  if (!xml.includes(perm)) {
    inject += `    <uses-permission android:name="${perm}" />\n`;
  }
}
xml = xml.replace("<application", inject + "\n    <application");
fs.writeFileSync(manifestPath, xml, "utf8");
console.log("Android sounds & permissions configured successfully.");
