# Maschwing on Maschine+ · experimental

Start the session from a computer. The instrument serves the web page and files directly. Once started, the computer can disconnect. No account or software installation on the phone. Your browser must be on the same trusted private network.

**HTTP is unencrypted.** The random link is a bearer credential. A network observer could read the link or files. Use a private, isolated network with people and devices you trust. Never forward port 8765, expose the service to the internet, post the link or use public Wi-Fi. MCP is unnecessary. Keep it off.

## Start

Save your project and use a backed-up test card. Do not enter USB Storage mode or remove the card during a session. Read NI's guide and the device's /AGENTS.md before starting. Check the SSH key of the intended unit first. The launcher uses your existing trusted entry with strict checking. It targets NativeOS 2.4.0 and exFAT. Review launch.py and server.py before running them.

```powershell
python -I -B device/launch.py --check
python -I -B device/launch.py
```

Enter the SSH password only at the terminal prompt. The launcher prints the complete private URL including its random fragment. Open it on a phone or computer. The direct IPv4 link avoids ambiguous local hostnames. The browser removes the key from the address bar after opening. Use the original link again after a refresh. For a different instrument pass --host with its separately trusted mDNS name or private IPv4 address.

Select **End session** to stop the web service for all browsers. Closing a tab leaves it running until the 30-minute timeout. To stop it via SSH, run `python -I -B device/launch.py --stop` with the same host option. Turn SSH off when finished.

## Hardware test

On December 18, 2026, a tester reported that the service started on one physical Maschine+, the browser displayed music folders and one file downloaded successfully. The report did not include a checksum comparison. Tested build [daaa312](https://github.com/dspmax/maschwing/commit/daaa312f3584353d1add6c0117c23b8972c14126).

To extend coverage, try searching for a known WAV in a nested folder and previewing it from the results. After selecting **End session**, check that the original private link no longer opens the library. Report the browser and firmware version without sharing the link, network addresses or file names.

## Limits

- Only named music folders in launch.py are mapped into the browser. The SD root, Custom Resources, plug-in directories and OS are outside the interface. Files are filtered by extension, not inspected for ownership. Keep sensitive material out of shared folders.
- Read-only browsing, recursive search by filename, browser WAV playback and single-file downloads up to 64 MiB. A broad search can return partial results. Browser downloads do not include the Windows bridge's on-disk checksum verification.
- No hardware upload, modification, installation, transport controls, Live View or system command endpoint. An authenticated client can end this temporary session.
- A short SSH bootstrap reads the guide and release details, stages a fixed web bundle under /run and launches a transient systemd unit. It uses a dynamic user, the card's disk group, PrivateDevices, read-only storage and resource limits. Startup checks the visible device nodes and mount flags. The service has no autostart. It never restarts Maschine, remounts its system partition or changes its configuration.
- The launcher checks that the web page responds before returning. If systemd, Python or the mounted card differ, stop and report the error without weakening isolation. Hardware validation remains necessary. Use only a spare unit or card for initial testing.
