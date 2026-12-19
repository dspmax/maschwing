# Maschwing on Maschine+ · experimental

> **Experimental community software. Download and use at your own risk.** Back up your projects and samples first. Data loss, device problems and network exposure are possible. Provided as is, without warranty to the extent permitted by law. Independent of Native Instruments and inMusic. [Read the safety and liability notice](../SAFETY.md) before connecting.

Start the session from a computer. The instrument serves the web page and files directly. Once started, the computer can disconnect. No account or software installation on the phone. Your browser must be on the same trusted private network.

**HTTP is unencrypted.** The random link is a bearer credential. A network observer could read the link or files. Use a private, isolated network with people and devices you trust. Never forward port 8765, expose the service to the internet, post the link or use public Wi-Fi. Keep MCP off unless testing the optional mirror.

## Start

**[Open the starter instructions](START.md)** for Mac, Windows and Linux. The test kit runs the service on Maschine+. Your computer only needs an SSH client to start it. The starter focuses on music folders. Leave MCP off.

### Developer launch from source

For an offline packaging check use `python3 -I -B device/launch.py --check` from the repository root. For an authorized hardware test after the starter precautions, use `python3 -I -B device/launch.py`. On Windows use `python` in place of `python3`. Supply `--host` for a different already verified unit or `--stop` to stop the session on that host. A browser refresh needs the original private link.

## A session at the instrument

- To compare two versions on one card, open **Projects**, check exactly two project files in separate dedicated folders, then choose **Inspect two projects**. A and B follow the order you checked them. Confirm the paths and transfer estimate, then choose **Compare files**. Only matching paths with equal sizes need a byte comparison. A match covers the listed files only. External dependencies and plug-in availability remain unknown.

- **Projects** and **Presets** share a scan of allowed folders. The browser requests one batch at a time and keeps the index in this tab. Each batch covers up to 1,024 steps or 128 results, yielding after roughly 50 ms of work where possible. Only one scan can run per instrument. Cancel it or wait 20 seconds after the last request before starting a new scan. A partial scan can mean skipped folders or the limits of 80,000 scan steps, 20,000 results or 8 MiB of row data. Use folder browsing to investigate missing entries.
- Type words from the filename or parent folders. Preset categories come from extensions. Internal plug-in tags and sample dependencies are not inspected. Choose **Open folder** and then **Back** to return to the filtered list. Choose **Rescan** after changing files on the instrument.
- Check projects and presets across folders, name the selection under **Collections** and save the private JSON list. Reopen it against the intended card. A match uses path, size and modification time alone. Same-sized edits with unchanged timestamps and matching paths on other cards can look identical. **Check matched files** adds available files from both views to the existing selection. Review before downloading. A collection contains no audio, presets or projects. No imported path is sent to the instrument.
- In a mirror-enabled session, choose **Show screens** in the library, then **Capture once** or **Start mirror**. A wide screen puts the displays beside the list. Narrow screens put them above it. Hiding the viewer pauses capture.

- **Kit Prep** keeps the sound copies in browser memory. Select a WAV and choose **Add to kit**, or check several WAVs before adding them. Choose an empty pad for the starting position. Add local files with **Local WAVs**. Supported input is mono or stereo PCM WAV at 16 or 24 bits, up to 16 MiB per sound and 64 MiB total. Preview with a tap or the displayed keys. Choose **Move / swap** and tap the destination. **Save WAV pack** downloads a ZIP with numbered WAVs, leaving gaps for empty pads. This does not load sounds into a native group. Export before ending or refreshing the session.
- Search across allowed folders. Use the type filters to find sounds, MIDI, projects or presets. The star, Recent list and current selection last for this tab. Folder favorites work too.
- Select a WAV for a waveform. Use Space for playback, L for looping and the arrow keys to move through files. Audio plays through the browser. A phone may require a tap to start sound.
- Check files across folders and choose **Review**. Remove unwanted files from the selection, check the total and choose **Download ZIP**. The archive keeps the browser's library folder names by default. These are display names and may differ from the card layout. If two names would collide or a name is unsafe for unpacking, turn off **Keep library folders and filenames** for a flat numbered archive.
- The browser builds the archive locally, up to 100 files and 128 MiB combined. Only the selected files are included. A project may depend on external samples. A selection ZIP cannot substitute for a verified card backup.
- Beat sketch is confined to the offline demo. The device bundle omits the sequencer and MIDI editor. This service cannot change a project.

## Project handoff over Wi-Fi

On Maschine+, [NI documents](https://docs.native-instruments.com/online-guides/maschine-plus-manual/en/working-with-maschine-) **FILE** then **SAVE AS** (Button 3). Select **Project** with Knob 1 and include samples with Knob 3. Leave removal of unused samples off. Save under a fresh name and check the actual folder on your card. The folder layout, included recordings and exact controls still need confirmation on the target firmware.

After a project ZIP download, extract it and choose **Check extracted folder** in the same tab. Select the folder containing the project file. The browser compares the extracted files with the bytes used to build the ZIP, without sending the selected files to the instrument. A renamed outer folder is fine. Extra files are listed separately. Missing or changed files are listed by relative path.

This one-time check requires browser folder selection support. The tab retains the latest ZIP source files in memory until you check a copy, clear the check, start packaging another project or end the session. Only select your own dedicated project folder on a trusted network. Matching files do not establish that every external sample or plug-in is available.

For a quick copy, open **Projects**, select a project in its own folder and choose **Download folder ZIP**. Extract it on your computer and open the copy in Maschine. **Project file only** skips the samples. To check what will travel with the project first, choose **Inspect project folder**. Only supported music files within the folder are included. The ZIP cannot confirm that the project has every external dependency.

1. Start with a saved, dedicated folder. On desktop use [NI's Save Project with Samples procedure](https://support.native-instruments.com/support/solutions/articles/69000879595-maschine-sharing-projects-across-multiple-computers). Keep one .mxprj or .mprj at the folder's top level. Avoid making changes while copying.
2. **From the instrument**, locate a project in a subfolder and choose **Inspect project folder**. A scan collects supported music files in that folder and its subfolders. It refuses a whole library root, multiple projects or an incomplete scan. If projects share a directory, use manual selection and Review instead.
3. **From a computer**, choose **Project handoff → Choose folder** in the downloaded offline demo or a trusted session. Use a browser with folder selection support. The browser may describe this as an upload. This build reads the files locally. Select only the dedicated folder. For private material prefer the offline copy, since device HTTP is unencrypted.
4. **Compare files** checks A against B using exact relative names and bytes. Folder names at the top may differ. One-sided names, including renames and case changes, appear separately. The results describe the selected snapshots. Reselect after making edits. Timestamps do not determine which version wins.
5. Use **ZIP A** or **ZIP B** to package the corresponding folder with its name and nested structure. Extract into a new location, open it in Maschine and listen for missing samples. Computer-to-card delivery and automatic sync are future work.

A project ZIP contains only supported files in that folder. The tool does not parse project contents, locate external dependencies, validate plug-ins, install software or merge changes. Limits are 100 files, 64 MiB per file and 128 MiB combined. Instrument scans additionally stop at 40 folders or 10 levels below the project directory. Instrument paths, sizes and modification times are checked again after reading. The scan is not an atomic snapshot. A same-size change under the same timestamp could escape detection.

## Optional dual-screen snapshots

Both displays arrive in one image. The two clocks show when the browser received and decoded that image, using the browser's local time. After 15 seconds without a new frame the image turns gray and shows **Old snapshot**. This warning runs locally and makes no network requests. Select **Capture once** for a fresh check. Returning to a hidden tab leaves automatic capture paused.

End any previous session first. On a trusted isolated network, enable MCP Server on the instrument and launch with `python -I -B device/launch.py --mirror`. Choose **Screen mirror** and capture once or select **Start mirror**. A frame contains both displays. Choose a 1, 2 or 5 second delay after each request. Leaving the view or hiding the tab pauses capture. Test one frame first during idle playback and stop if audio suffers.

**[NI's MCP Server](https://docs.native-instruments.com/online-guides/maschine-plus-manual/en/maschine-plus-lab) has no password.** Other clients on the network can control the unit independently while it is enabled. Turn it off when done. Ending Maschwing does not disable MCP. The default bundle omits the capture adapter. When included it asks the local server only for `get_hardware_screenshot`, plus protocol setup and teardown. There is no general MCP proxy.

## Hardware test

On December 18, 2026, a tester reported that the service started on one physical Maschine+, the browser displayed music folders and one file downloaded successfully. The report did not include a checksum comparison. Tested build [daaa312](https://github.com/dspmax/maschwing/commit/daaa312f3584353d1add6c0117c23b8972c14126).

The new player, batch export, beat editor and dual-screen path still need tests on a real unit. To extend coverage, try searching for a known WAV in a nested folder and previewing it from the results. After selecting **End session**, check that the original private link no longer opens the library. Report the browser and firmware version without sharing the link, network addresses or file names.

## Limits

- Only named music folders in launch.py are mapped into the browser. The SD root, Custom Resources, plug-in directories and OS are outside the interface. Files are filtered by extension, not inspected for ownership. Keep sensitive material out of shared folders.
- Read-only browsing, recursive search by filename, browser WAV playback and single-file downloads up to 64 MiB. A broad search can return partial results. Browser downloads do not include the Windows bridge's on-disk checksum verification.
- No hardware upload, modification, installation, transport controls or system command endpoint. An authenticated client can end this temporary session.
- A short SSH bootstrap reads the guide and release details, stages a fixed web bundle under /run and launches a transient systemd unit. It uses a dynamic user, the card's disk group, PrivateDevices, read-only storage and resource limits. Startup checks the visible device nodes and mount flags. The service has no autostart. It never restarts Maschine, remounts its system partition or changes its configuration.
- The launcher checks that the web page responds before returning. If systemd, Python or the mounted card differ, stop and report the error without weakening isolation. Hardware validation remains necessary. Use only a spare unit or card for initial testing.
