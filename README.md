<p align="center">
  <img src="build/icon.png" width="128" alt="Boinky">
</p>

<h1 align="center">Boinky</h1>

<p align="center">
  <b>A tiny robot that lives on your desktop.</b><br>
  It thinks while you type, sings “wooooo” when you throw it, and keeps your sticky notes, reminders and focus timer one triple-tap away.
</p>

<p align="center">
  <a href="../../releases/latest"><img alt="Download" src="https://img.shields.io/github/v/release/abhishektyagi2912/Boinky?label=download&color=ff8a2a"></a>
  <img alt="Windows" src="https://img.shields.io/badge/Windows-10%20%7C%2011-0078d4">
  <img alt="macOS" src="https://img.shields.io/badge/macOS-Apple%20Silicon%20%7C%20Intel-111">
  <img alt="License" src="https://img.shields.io/badge/license-MIT-34d17a">
</p>

<p align="center">Made with ♥ by <b>TechyZnCode</b></p>

---

## ✨ What Boinky does

| | Feature | What happens |
|---|---|---|
| 🧠 | **Thinks while you type** | Boinky sits down, its eyes turn into loading spinners (they spin faster when you type faster), and the antenna glows. When you stop or press Enter, it says **“Got it!”** with sparkles. |
| 🎢 | **Throw it** | Drag Boinky and fling it. It sings **“wooooo”**, and the pitch follows how it flies. It boings when it lands and gets dizzy (@_@) if you throw it too hard. |
| 👆 | **Tap it** | **1 tap** = poke · **2 taps** = backflip · **3 taps** = opens the panel |
| 📝 | **Sticky notes** | Write notes in 6 colors and pin any of them onto your desktop as a real sticky note. You can keep it on top, and it auto-saves. |
| ⏰ | **Reminders** | Set one in 5 min, 15 min, 1 h, tomorrow at 9 AM, or any date and time, and repeat it daily if you like. When it's due, Boinky **jumps around ringing** until you click it, and you also get a system notification. |
| 🎯 | **Focus timer** | Choose 15, 25, 45 or 60 min sessions, or a 5 min break. Boinky sits quietly with a countdown, cheers at halfway, and throws **confetti** 🎉 at the end. |
| 🎧 | **Dances to music** *(Windows)* | Play a song and Boinky dances on the beat, with floating ♪ notes. |
| 🍎 | **Mac notch island** | On MacBooks, Boinky lives in the notch, which becomes a dynamic island. It opens while you type and shows *“Thinking… 72 wpm”*, then *“✓ Got it”*. |
| 💬 | **A real personality** | Morning greetings, water and stretch reminders, 20-20-20 eye breaks, typing records, a cute robot voice, and naps when you're away (zZz). |
| 🎨 | **Make it yours** | 6 antenna colors, 3 sizes, home on the taskbar/Dock or the top island, and sound/voice/quiet toggles. |
| 👀 | **Alive** | Its eyes follow your mouse. Hover over it to pet it (♥ eyes). It walks, runs, hops, does flips and dances, and chases your cursor. |

## 📥 Install

Download from the **[latest release](../../releases/latest)** or from the website:

| Platform | File |
|---|---|
| Windows 10 / 11 | `Boinky-Setup.exe` |
| macOS (Apple Silicon: M1–M4) | `Boinky-mac-arm64.dmg` |
| macOS (Intel) | `Boinky-mac-x64.dmg` |

- **Windows:** run the installer. If SmartScreen appears, click **More info → Run anyway**.
- **macOS:** open the `.dmg` and drag Boinky into Applications. The first time, **right-click → Open** (or go to System Settings → Privacy & Security → **Open Anyway**). For typing sync, allow Boinky under **Privacy & Security → Accessibility**.

Everything you need is in the installer, so nothing else has to be installed. Boinky starts automatically at login, and you can turn that off in settings.

## 🎮 How to use

- **Right-click** Boinky, or click its tray / menu-bar icon, for the menu.
- **Triple-tap** Boinky to open the **Notes · Reminders · Focus · Settings** panel.
- **Drag** to pick it up and **flick** to throw it.

## 🔒 Privacy

- Boinky only notices **that** a key was pressed, and whether it was Enter. It **never** knows or stores which keys you press.
- Notes, reminders and stats are saved **only on your computer**. Nothing is ever sent anywhere.
- *Dance to music* only measures how loud the sound is and where the beat falls, in memory. Audio is never recorded.

## 🛠 Build from source

Requires **Node.js 20+**.

```bash
npm install
npm start          # run Boinky in dev mode
npm run dist:win   # → dist/Boinky-Setup.exe
npm run dist:mac   # → dist/Boinky-mac-arm64.dmg + Boinky-mac-x64.dmg (run on a Mac)
```

### Project layout

```
src/
  main.js            app shell: overlay window, tray, keyboard sync, reminders, focus, sticky windows
  preload.js         safe bridge between windows and main
  renderer/          the robot: app.js (brain, physics, animation), sfx.js (synth sounds),
                     fx.js (confetti/hearts/notes), music.js (beat detection), thoughts.js
  panel/             triple-tap panel (notes, reminders, focus, settings)
  sticky/            desktop sticky-note window
docs/                landing page with the 3D Boinky (GitHub Pages)
scripts/             icon generator, macOS ad-hoc signing
.github/workflows/   builds the .exe + .dmg on every version tag
```

## 🚀 Publishing (for maintainers)

1. **Create a GitHub repo** named `boinky` and push this folder.
   If your username or repo name is different, change `REPO` at the top of [`docs/app.js`](docs/app.js) and the `homepage` in `package.json`.
2. **Release the installers:**
   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```
   GitHub Actions builds `Boinky-Setup.exe` and both `.dmg` files and attaches them to a new Release.
3. **Turn on the website:** go to repo **Settings → Pages → Deploy from branch → `main` / `/docs`**.
   Your site goes live at `https://<user>.github.io/boinky/`, and its download buttons always point to the latest release.

To remove the security warnings, sign the builds with a Windows code-signing certificate and an Apple Developer ID. electron-builder picks them up from the `CSC_LINK` / `CSC_KEY_PASSWORD` secrets.

## 📄 License

MIT © TechyZnCode
