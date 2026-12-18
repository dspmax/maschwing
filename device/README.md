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

- Search across allowed folders. Use the type filters to find sounds, MIDI, projects or presets. The star, Recent list and current selection last for this tab. Folder favorites work too.
- Select a WAV for a waveform. Use Space for playback, L for looping and the arrow keys to move through files. Audio plays through the browser. A phone may require a tap to start sound.
- Check individual files in different folders and select **ZIP**. The browser builds a flat, numbered archive of up to 100 files and 128 MiB in total. A project has external dependencies. A selection ZIP is unsuitable as a restorable project backup.
- Choose a lane and **Use in beat** on a short WAV (up to 4 seconds, 8 MiB, mono or stereo PCM). In **Beat sketch**, tap pads to audition, toggle steps or add soft hits. **Save WAV** includes the kit and wraps drum tails. **Save MIDI** exports a type 0 file on channel 10. Undo covers pattern and tempo edits. Sound replacements last until reload.
- Select a MIDI file and **Load first bar**, or use **Import MIDI** from the computer. Type 0 and 1 files up to 1 MiB are supported. The editor takes the first four beats, reads notes 36, 38, 42 and 46 across tracks and channels, rounds to sixteenths and keeps the strongest overlapping hit. Other notes and later bars are skipped. Only an initial tempo from 40 to 240 BPM applies. Export your work before the session ends.

## Optional dual-screen snapshots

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
