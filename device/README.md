# Maschwing on Maschine+ · experimental

> **Experimental community software. Download and use at your own risk.** Back up your projects and samples first. Data loss, device problems and network exposure are possible. Provided as is, without warranty to the extent permitted by law. Independent of Native Instruments and inMusic. [Read the safety and liability notice](../SAFETY.md) before connecting.

Start the session from a computer. The instrument serves the web page and files directly. Once started, the computer can disconnect. No account or software installation on the phone. Your browser must be on the same trusted private network.

**HTTP is unencrypted.** The random link is a bearer credential. A network observer could read the link or files. Use a private, isolated network with people and devices you trust. Never forward port 8765, expose the service to the internet, post the link or use public Wi-Fi. Keep MCP off unless testing the optional mirror.

## Start

Save your project and use a backed-up test card. Do not enter USB Storage mode or remove the card during a session. Read NI's guide and the device's /AGENTS.md before starting. Check the SSH key of the intended unit first. The launcher uses your existing trusted entry with strict checking. It targets NativeOS 2.4.0 and exFAT. Review launch.py and server.py before running them.

```powershell
python -I -B device/launch.py --check
python -I -B device/launch.py
```

Enter the SSH password only at the terminal prompt. The launcher prints the complete private URL including its random fragment. Open it on a phone or computer. The direct IPv4 link avoids ambiguous local hostnames. The browser removes the key from the address bar after opening. Use the original link again after a refresh. For a different instrument pass --host with its separately trusted mDNS name or private IPv4 address.

Select **End session** to stop the web service for all browsers. Closing a tab leaves it running until the 30-minute timeout. To stop it via SSH, run `python -I -B device/launch.py --stop` with the same host option. Turn SSH off when finished.

## A session at the instrument

- To compare two versions on one card, open **Projects**, check exactly two project files in separate dedicated folders, then choose **Inspect two projects**. A and B follow the order you checked them. Confirm the paths and transfer estimate, then choose **Compare files**. Only matching paths with equal sizes need a byte comparison. A match covers the listed files only. External dependencies and plug-in availability remain unknown.

- **Projects** and **Presets** share a scan of allowed folders. The browser requests one batch at a time and keeps the index in this tab. Each batch covers up to 1,024 steps or 128 results, yielding after roughly 50 ms of work where possible. Only one scan can run per instrument. Cancel it or wait 20 seconds after the last request before starting a new scan. A partial scan can mean skipped folders or the limits of 80,000 scan steps, 20,000 results or 8 MiB of row data. Use folder browsing to investigate missing entries.
- Type words from the filename or parent folders. Preset categories come from extensions. Internal plug-in tags and sample dependencies are not inspected. Choose **Open folder** and then **Back** to return to the filtered list. Choose **Rescan** after changing files on the instrument.
- Check projects and presets across folders, name the selection under **Collections** and save the private JSON list. Reopen it against the intended card. A match uses path, size and modification time alone. Same-sized edits with unchanged timestamps and matching paths on other cards can look identical. **Check matched files** adds available files from both views to the existing selection. Review before downloading. A collection contains no audio, presets or projects. No imported path is sent to the instrument.
- In a mirror-enabled session, choose **Show screens** in the library, then **Capture once** or **Start mirror**. A wide screen puts the displays beside the list. Narrow screens put them above it. Hiding the viewer pauses capture.


- Search across allowed folders. Use the type filters to find sounds, MIDI, projects or presets. The star, Recent list and current selection last for this tab. Folder favorites work too.
- Select a WAV for a waveform. Use Space for playback, L for looping and the arrow keys to move through files. Audio plays through the browser. A phone may require a tap to start sound.
- Check files across folders and choose **Review**. Remove unwanted files from the selection, check the total and choose **Download ZIP**. The archive keeps the browser's library folder names by default. These are display names and may differ from the card layout. If two names would collide or a name is unsafe for unpacking, turn off **Keep library folders and filenames** for a flat numbered archive.
- The browser builds the archive locally, up to 100 files and 128 MiB combined. Only the selected files are included. A project may depend on external samples. A selection ZIP cannot substitute for a verified card backup.
- Beat sketch is confined to the offline demo. The device bundle omits the sequencer and MIDI editor. This service cannot change a project.

## Project handoff over Wi-Fi

1. Start with a saved, dedicated folder. On desktop use [NI's Save Project with Samples procedure](https://support.native-instruments.com/support/solutions/articles/69000879595-maschine-sharing-projects-across-multiple-computers). Keep one .mxprj or .mprj at the folder's top level. Avoid making changes while copying.
2. **From the instrument**, locate a project in a subfolder and choose **Inspect project folder**. A scan collects supported music files in that folder and its subfolders. It refuses a whole library root, multiple projects or an incomplete scan. If projects share a directory, use manual selection and Review instead.
3. **From a computer**, choose **Project handoff → Choose folder** in the downloaded offline demo or a trusted session. Use a browser with folder selection support. The browser may describe this as an upload. This build reads the files locally. Select only the dedicated folder. For private material prefer the offline copy, since device HTTP is unencrypted.
4. **Compare files** checks A against B using exact relative names and bytes. Folder names at the top may differ. One-sided names, including renames and case changes, appear separately. The results describe the selected snapshots. Reselect after making edits. Timestamps do not determine which version wins.
5. Use **ZIP A** or **ZIP B** to package the corresponding folder with its name and nested structure. Extract into a new location, open it in Maschine and listen for missing samples. Computer-to-card delivery and automatic sync are future work.

A project ZIP contains only supported files in that folder. The tool does not parse project contents, locate external dependencies, validate plug-ins, install software or merge changes. Limits are 100 files, 64 MiB per file and 128 MiB combined. Instrument scans additionally stop at 40 folders or 10 levels below the project directory. Instrument paths, sizes and modification times are checked again after reading. The scan is not an atomic snapshot. A same-size change under the same timestamp could escape detection.

## Optional dual-screen snapshots

End any previous session first. On a trusted isolated network, enable MCP Server on the instrument and launch with `python -I -B device/launch.py --mirror`. Choose **Screen mirror** and capture once or select **Start mirror**. A frame contains both displays. Choose a 1, 2 or 5 second delay after each request. Leaving the view or hiding the tab pauses capture. Test one frame first during idle playback and stop if audio suffers.

**[NI's MCP Server](https://docs.native-instruments.com/online-guides/maschine-plus-manual/en/maschine-plus-lab) has no password.** Other clients on the network can control the unit independently while it is enabled. Turn it off when done. Ending Maschwing does not disable MCP. The default bundle omits the capture adapter. When included it asks the local server only for `get_hardware_screenshot`, plus protocol setup and teardown. There is no general MCP proxy.

## Hardware test

On December 18, 2026, a tester reported that the service started on one physical Maschine+, the browser displayed music folders and one file downloaded successfully. The report did not include a checksum comparison. Tested build [daaa312](https://github.com/dspmax/maschwing/commit/daaa312f3584353d1add6c0117c23b8972c14126).

The remote index, collections, version comparison and dual-screen viewer still need tests on a real unit. To extend coverage, try searching for a known WAV in a nested folder and previewing it from the results. After selecting **End session**, check that the original private link no longer opens the library. Report the browser and firmware version without sharing the link, network addresses or file names.

## Limits

- Only named music folders in launch.py are mapped into the browser. The SD root, Custom Resources, plug-in directories and OS are outside the interface. Files are filtered by extension, not inspected for ownership. Keep sensitive material out of shared folders.
- Read-only browsing, recursive search by filename, browser WAV playback and single-file downloads up to 64 MiB. A broad search can return partial results. Browser downloads do not include the Windows bridge's on-disk checksum verification.
- No hardware upload, modification, installation, transport controls or system command endpoint. An authenticated client can end this temporary session.
- A short SSH bootstrap reads the guide and release details, stages a fixed web bundle under /run and launches a transient systemd unit. It uses a dynamic user, the card's disk group, PrivateDevices, read-only storage and resource limits. Startup checks the visible device nodes and mount flags. The service has no autostart. It never restarts Maschine, remounts its system partition or changes its configuration.
- The launcher checks that the web page responds before returning. If systemd, Python or the mounted card differ, stop and report the error without weakening isolation. Hardware validation remains necessary. Use only a spare unit or card for initial testing.
