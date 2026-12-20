# Maschwing

A Wi-Fi companion for **Native Instruments Maschine+ (Maschine Plus)**. Find a project, search your presets, audition a sample and download a copy from your browser. Leave the SD card in and USB Storage off.

## Try the Alpha 2 download preview

[Run the local preview](alpha2/README.md) to check two same-name projects, export their shared sample once and download a four-minute stereo master. This review branch uses synthetic files on your computer. The hardware starter below is still Alpha 1.

## [Get Alpha 1](https://github.com/dspmax/maschwing/releases/tag/v0.1.0-alpha.1)

| What you want to do | Download |
| --- | --- |
| Browse your Maschine+ over Wi-Fi | [Maschwing-Start.zip](https://github.com/dspmax/maschwing/releases/download/v0.1.0-alpha.1/Maschwing-Start.zip) |
| Try six-digit pairing and the Tile Drift screensaver offline | [Maschwing-Preview.zip](https://github.com/dspmax/maschwing/releases/download/v0.1.0-alpha.1/Maschwing-Preview.zip) |

Extract the whole ZIP and open **START-HERE.html**. Neither download needs desktop Python.

**On hardware** the starter opens a temporary, read-only session using a private link. Use NativeOS 2.4.0, an exFAT card and a computer with OpenSSH. Use trusted private Wi-Fi only. HTTP is unencrypted. Read the setup guide before unlocking Advanced Features. Turn SSH off when finished.

**In the offline preview** you can pair with a simulated instrument or frame your own photo across two displays. No hardware required. The on-device Manager and screensaver installer are still private.

> **Experimental community software. Download and use at your own risk.** Back up your projects and samples first. Data loss, device problems and network exposure are possible. Provided as is, without warranty to the extent permitted by law. Independent of Native Instruments and inMusic. [Read the safety and liability notice](SAFETY.md) before connecting.

## Check a project copy on your computer

In this development branch, extract the whole source ZIP and open **[examples/community/index.html](examples/community/index.html)** in a desktop browser. Choose **Try a missing sample** or select two dedicated project folders. Nothing gets sent to a server. You can also choose a folder on a drive your computer has mounted.

The check compares relative paths and exact bytes for supported files. It skips hidden paths and unrelated formats. Each folder needs one project at its top level. Limits are 100 included files, 64 MiB per file and 128 MiB total. Keep both folders unchanged during comparison. A match cannot tell you whether external sounds or plug-ins are installed. Reopen the copy in Maschine before relying on it.

**Try the next browser workflow.** Open **Browse a simulated card**, find both Night Drive projects, select both and choose **Copy project folders**. Notice the extra project in the shared folder. Download the ZIP, then check it in the same tab. In **Views**, save a filter and try importing it in a fresh tab.

**The QR layout is a simulation.** Its example address and code cannot connect to your Maschine+. The download links above still point to the original Alpha 1 kits. [See the exact Alpha 1 source](https://github.com/dspmax/maschwing/tree/v0.1.0-alpha.1) or [read the roadmap](ROADMAP.md).

**Our goal** is to make it easy to pick up a track wherever you left it. Imagine taking a beat from standalone to desktop, seeing which samples it needs before you leave the studio, then bringing the next version back without losing the original. We also want one place to discover the plug-ins, scripts and utilities other Maschine owners build.

**When did you last reach for a USB cable or card reader?** [Tell us what you were trying to do](https://github.com/dspmax/maschwing/issues/new?title=Workflow%3A%20&body=I%20was%20trying%20to%20...%0A%0AWhat%20got%20in%20the%20way%20was%20...%0A%0AI%20wish%20I%20could%20...). A few lines about your last session are enough. Leave private links and personal files out of public issues.

**Experimental · Read-only · NativeOS 2.4.0**  
Save your project and back up the card first. Use a private network. [Safety and liability](SAFETY.md) · [NI's setup guide](https://docs.native-instruments.com/online-guides/maschine-plus-manual/en/maschine-plus-lab)

## Start with your Maschine+

You need the **Maschwing-Start.zip** test kit and a Mac, Windows or Linux computer with OpenSSH. Your computer starts the session. Maschine+ hosts it. You need no desktop app or Python installation.

1. **On Maschine+** join the same trusted Wi-Fi as your computer. Press **SETTINGS → SYSTEM → ADVANCED** (Button 2). If locked, read the warning first. **Unlocking is permanent.** Enable **SSH Access** and note the password. Browsing needs no other advanced feature.
2. **On the computer** extract the starter ZIP and open **START-HERE.html**. Follow the first-time SSH identity check. Start the launcher for your system and enter the password only at the terminal prompt.
3. **In a browser** open the complete private link the launcher prints. Try a WAV. The same link works on a phone or tablet on your network. Choose **End session** when done and turn SSH Access off.

[First-time setup and launch instructions](device/START.md) · [Projects, downloads and limitations](device/README.md)

Sessions expire after 30 minutes. Traffic uses unencrypted HTTP. Keep the link private. This prerelease uses a private link for hardware sessions. The six-digit code works in the simulation only. GitHub's **Download ZIP** contains the developer source.

## Try it without hardware

In this source checkout open **web/index.html** in your browser. The demo generates its own sounds. Choose **Views → Drum hits**, play a kick, select some sounds, then choose **Review** to download a ZIP. Demo imports stay in memory.

## Things to try

- **Instrument → Check now** checks shared folders one at a time without MCP. Open a folder or choose **Find in Projects** to look beyond Recent. A partial list can miss files. [Before considering a reset](SAFETY.md#if-projects-disappear-from-the-browser)

- **Compare versions.** In Projects, choose **Same filename**, check the two Night Drive projects in the demo and select **Inspect two projects**. Review the folders before choosing **Compare files**. The demo files are synthetic placeholders.

- **Projects** lists project files across the allowed music folders, newest first. Select a project to inspect its folder or go directly to the source folder.
- **Presets** searches user files by name and folder. Filter by type, then choose **Same filename** to review names used in multiple folders. This compares names only.
- **Collections** saves checked projects and presets as a private list on your computer. Reopen it to see which paths still match the scanned dates and sizes. Keep your music backups separately.
- **Show screens** (offline demo or developer mirror mode only) keeps both displays beside the library. Capture once or start automatic refresh, which is off by default. The suggested interval is five seconds. The browser labels old snapshots after 15 seconds. The offline demo uses simulated displays.
- **Take several projects home.** Save with samples, then check projects in **Projects → Copy project folders**. Review the supported files before downloading one ZIP. A shared folder includes every project inside it once. Keep projects unchanged through both reads. Limits are 40 folders, 10 levels below each selected folder, 64 MiB per file and 99 music files plus one manifest within 128 MiB. Library roots and incomplete scans are refused.
- **Check a batch later.** Keep Maschwing-Verify.html from the matching Preview ZIP on your computer. Extract the project ZIP into a fresh folder. Open the verifier offline, select the folder directly containing Maschwing-copy.json and review every difference. Repeat with the same folder after correcting a problem. This compares browser-visible files to an unsigned SHA-256 reference. It cannot check external samples or prove the project opens in Maschine.

- **Check a copy.** Select a project and choose **Download folder ZIP**. Extract it, then choose **Check extracted folder** in the same tab. This compares the included files. Open the copy in Maschine to check external dependencies. [What a copy leaves out](SAFETY.md#if-projects-disappear-from-the-browser).


- **Kit Prep.** Combine local WAVs and sounds checked in the library. Audition the 16 pads, move or swap sounds, and save a numbered WAV pack. In the offline demo choose **Kit Prep → Try a kit**. The ZIP contains original audio and preserves pad positions in filenames. It does not create a native Maschine group.
- **Find sounds.** Search across allowed music folders, preview WAVs and mark favorites. Collect a set across folders, then download the originals with their folder names or a flat numbered set.
- **Compare projects.** Compare two dedicated project folders by relative path and bytes. Package one version while retaining its folder structure. [Project handoff](device/README.md#project-handoff-over-wi-fi) explains how to check for missing samples.
- **Screensavers.** Try Tile Drift in the offline demo or open build/Tile-Drift.html after building. Pick a panorama, adjust motion, speed and lighting, then save or reopen a preset. Personal photos stay in the preview. Save assets exports two 480 x 272 images and a move list for development. The public starter has no settings writer or screensaver installer.

The current instrument service has no upload, delete or installation action. [Hardware evidence](device/README.md#hardware-test) covers an earlier build. The new starter needs testing on each computer platform with an instrument.

## Why Maschwing

I wanted to grab a sample from my Maschine+ without pulling the SD card or going into USB Storage mode. After a few card repairs, even copying a single WAV felt like a gamble. That's where Maschwing started.

## Credits

**Created and creatively directed by Serge ([@dspmax](https://github.com/dspmax)).** Serge designs the workflows, tries them on his Maschine+ and decides what earns a place in the next build.

**Astra** is Serge’s AI development partner on the browser interface, Wi-Fi transfers and automated tests.

**Kiro** is helping prototype a separate project handoff tool for comparing edits made on Maschine+ and a computer. That experiment is still outside the main build.

## For developers

[Offline checks](AGENTS.md) · [Extensions](EXTENDING.md) · [Simulator](SIMULATOR.md) · [WAV inbox rehearsal](inbox/README.md) · [Roadmap](ROADMAP.md)

For a source checkout, use Python 3.11+ and Node 20+ for offline tests. Building only the starter needs Python on the build machine. Use python3 on macOS or Linux.

~~~sh
python -I -B tools/dev.py check
python -I -B tools/dev.py build
~~~

Build writes the starter, demo and source archive under build/. Extract build/Maschwing-Preview.zip and open START-HERE.html to try the comparison, library, pairing, Tile Drift and ZIP verification. In Check a project ZIP, choose Changed-sample.zip. Expect three matching files and one changed WAV. The historical Windows bridge is retained for regression testing in source only. Keep it out of the starter. Run `python -I -B tools/dev.py inbox` to try **Import WAVs** in the library with disposable local storage.

### Try pairing on one computer

Run `python -I -B tools/dev.py pair` and open the printed loopback address on the same computer. The terminal stands in for the instrument. All music is synthetic.

1. Enter the six digits in the browser within two minutes.
2. Compare the labels. If they match, type the six-character label in the terminal within one minute, press Enter and choose **Open library** in the browser. Type **STOP** to cancel.
3. Try **Instrument > Check now > Find in Projects**. Choose **End session** when done. The read-only session lasts up to 15 minutes. Restart the command to pair again.

This developer test has no screen capture, MCP or LAN access. The device starter still uses the private link described above. Use `python -I -B tools/dev.py preview` to test simulated displays separately.

**License pending.** Feedback and test results are welcome. Please hold code submissions and redistribution until licensing is settled.

## Join in

Musicians can [report a hardware test](https://github.com/dspmax/maschwing/issues/new?template=hardware.md). Developers can [pick an open issue](https://github.com/dspmax/maschwing/issues) or [propose an extension](https://github.com/dspmax/maschwing/issues/new?template=extension.md). Start with [how we review changes](CONTRIBUTING.md). Share the exact release and firmware you tested, including what broke.


## Inspiration

Thanks to **Charles Vestal and the contributors to [Schwung for Ableton Move](https://github.com/charlesvestal/schwung)**. Seeing what a community could build around Move inspired this project and its name. Visit [schwung.dev](https://schwung.dev/) to see their work.

Maschwing is an independent community project. It has no official affiliation with Schwung, Native Instruments, inMusic or Ableton.
