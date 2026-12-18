# Maschwing

Browse Maschine+ over Wi-Fi, audition sounds and take a set of files back to your computer. **Experimental build.** The device service is read-only. Uploads, installs and automatic sync are future work.

**[Download the source ZIP](https://github.com/dspmax/maschwing/archive/refs/heads/main.zip)** · [Make a library view](EXTENDING.md) · [Device setup](device/README.md) · [Roadmap](ROADMAP.md)

> **Experimental community software. Download and use at your own risk.** Back up your projects and samples first. Data loss, device problems and network exposure are possible. Provided as is, without warranty to the extent permitted by law. Independent of Native Instruments and inMusic. [Read the safety and liability notice](SAFETY.md) before connecting.

## First five minutes

1. Extract the ZIP. Open **web/index.html** directly on a computer. The demo generates its own sounds. You can leave your Maschine+ off.
2. Click **Views → Drum hits**. Preview a kick, pick a snare, check both and choose **Review**. Download a ZIP with the original library folder names.
3. To try a community-style filter, import [liquid-drums.json](examples/views/liquid-drums.json) under **Views**. These JSON definitions filter existing results in your browser. [See the format and examples](EXTENDING.md).
4. For a real instrument, read the [device guide](device/README.md) first. Only startup, browsing and a single file download were confirmed on the earlier hardware build. The new features still need independent testing.

## Remote library

- **Compare versions.** In Projects, choose **Same filename**, check the two Night Drive projects in the demo and select **Inspect two projects**. Review the folders before choosing **Compare files**. The demo files are synthetic placeholders.

- **Projects** lists project files across the allowed music folders, newest first. Select a project to inspect its folder or go directly to the source folder.
- **Presets** searches user files by name and folder. Filter by type, then choose **Same filename** to review names used in multiple folders. This compares names only.
- **Collections** saves checked projects and presets as a private list on your computer. Reopen it to see which paths still match the scanned dates and sizes. Keep your music backups separately.
- **Show screens** keeps the dual display viewer with the library when mirroring is enabled. Start capture explicitly. The offline demo uses simulated displays.


## Local development

Run from the extracted folder with Python 3.11+ and Node.js 20+. Use `python3` where applicable. The demo itself needs only a browser.

```sh
python -I -B tools/dev.py check
python -I -B tools/dev.py build
python -I -B tools/dev.py preview
```

Build writes **build/Maschwing-Demo.html** and **build/Maschwing-Source.zip**. Preview serves test data on this computer with the device HTTP handler. Use **End session** when finished.

**Licensing is pending.** We're collecting workflow ideas and test reports. Please hold code submissions and redistribution for now. [How to help](CONTRIBUTING.md).

## Find a sound and take it with you

Open [web/index.html](web/index.html) from a downloaded copy. Search for **kick**. Preview the matches and star the ones you like. Check files from different folders, choose **Review** and download a ZIP that keeps the library folders and filenames. Try **Utilities → Tile Drift** with a wide photo to preview a self-solving puzzle on both displays.

**Project handoff** compares two saved folders or one device project folder and a computer copy. It reports identical, different and one-sided files and packages a selected version with its folder structure. Follow the [handoff guide](device/README.md#project-handoff-over-wi-fi) before relying on a copy. The instrument remains read-only.

The device browser focuses on library utilities. The standalone sequencer remains in the offline demo under **Offline experiments**. It cannot send a pattern to a Maschine project.

[Roadmap and contribution ideas](ROADMAP.md) · [Device quick start](device/README.md) · [Offline checks](AGENTS.md)

## Which version should I use?

- **Contributors** can open [web/index.html](web/index.html) locally after downloading the repository. The offline demo generates its own WAV files and simulates uploads in memory. See [SIMULATOR.md](SIMULATOR.md) for the planned virtual panel and [AGENTS.md](AGENTS.md) for tests and handoff instructions.
- **Device-hosted browser** is an [experimental read-only service](device/README.md) on port 8765. Search approved music folders, preview WAVs and download files from a phone or laptop on trusted private Wi-Fi. Requires an SSH launch. Add `--mirror` to opt in to dual-screen snapshots via NI MCP. Leave MCP off for ordinary browsing.
- **Windows users** can continue using the original SSH bridge below for verified downloads and experimental MCP Live View.

## Why Maschwing

I wanted to grab a sample from my Maschine+ without pulling the SD card or going into USB Storage mode. After a few card repairs, even copying a single WAV felt like a gamble. That's where Maschwing started.

The bigger idea is one place to work with your music, see what's on both displays and find extensions that other musicians have actually tried. If three people want a better sample browser, let's give them a shared one to improve.

**Hardware testing has started.** A tester confirmed browsing and a file download on a physical Maschine+ using both the Windows bridge and the separate [device-hosted browser](device/README.md#hardware-test). Keep a backup of your music.

| Area | In this prototype | Next |
| --- | --- | --- |
| Files | Browse exFAT folders, preview WAVs on the PC and verify individual downloads with SHA-256 | [Upload a WAV without overwriting anything](https://github.com/dspmax/maschwing/issues/1) |
| Live View | Capture both screens via MCP, refresh on demand or every two seconds, optionally control playback | [Measure lag and audio impact](https://github.com/dspmax/maschwing/issues/2) |
| Community | [Catalog format and review process](catalog/README.md) for VST plug-ins, Lua scripts and tools | [Propose a first listing](https://github.com/dspmax/maschwing/issues/3) |

Hardware uploads, deleting files and installing extensions are outside this build. Live View takes snapshots. It does not stream audio. A project file alone does not include its referenced samples.

## Try it on Windows

Use Python 3.11 or newer with the Windows OpenSSH client. The device check currently accepts **NativeOS 2.4.0** with an exFAT SD card. Leave USB Storage mode off. No extra Python packages are required.

1. Read [NI's Maschine Plus Lab guide](https://docs.native-instruments.com/online-guides/maschine-plus-manual/en/maschine-plus-lab) and the device's `/AGENTS.md`. Use a trusted private network. Enable SSH only if comfortable with root access. Verify the device's SSH key before trusting it. The app requires an existing trusted entry for `maschine-plus.local` and refuses changed keys.
2. Download and inspect [maschwing.py](maschwing.py). From PowerShell in its folder, run the following. The first command works offline.

```powershell
python -I -B .\maschwing.py --self-test
python -I -B .\maschwing.py
```

3. Enter the device password at the SSH prompt only. A browser tab opens on your PC. Keep the full local URL private. Try a short WAV you can afford to lose. Downloads go to a new folder under `Downloads\Maschine-M01`. The limit is 64 MiB per supported file and 5,000 entries per folder.
4. For **Live View**, turn on MCP Server on Maschine+ and select the tab. **NI's MCP server has no password. Anyone on the network can control the device while it is enabled.** Switch it off when finished. Play and Stop require launching with `--transport` and pressing a button. Check playback on the hardware if a command times out.
5. Click **Disconnect** and disable device services you no longer need. Disconnecting does not stop playback or turn off SSH or MCP.

The browser listens on the PC's loopback interface. One short-lived Python process runs on the device over SSH. Inspect that code offline with `--preview`. SD access is read-only in this prototype. The optional NI discoveries scan records matching documentation and exported script references under `Downloads\Maschwing\Surveys` on the PC. Keep those reports private.

## Join in

Musicians can [report a hardware test](https://github.com/dspmax/maschwing/issues/new?template=hardware.md). Developers can [pick an open issue](https://github.com/dspmax/maschwing/issues) or [propose an extension](https://github.com/dspmax/maschwing/issues/new?template=extension.md). Start with [how we review changes](CONTRIBUTING.md). Share the exact release and firmware you tested, including what broke.


## Inspiration

Thanks to **Charles Vestal and the contributors to [Schwung for Ableton Move](https://github.com/charlesvestal/schwung)**. Seeing what a community could build around Move inspired this project and its name. Visit [schwung.dev](https://schwung.dev/) to see their work.

Maschwing is an independent community project. It has no official affiliation with Schwung, Native Instruments, inMusic or Ableton.
