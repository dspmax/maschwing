# Alpha 2 download preview

Try taking two versions of a beat and their shared sample to the studio. Then download a finished four-minute stereo WAV. Everything in this preview is synthetic. No instrument, SSH, network share or package installation is needed.

From the repository root with Python 3.11 or newer, run

```sh
python -I -B alpha2/preview.py
```

Open the printed loopback address on the same computer and enter the six digits within two minutes. Allow about 70 MB for temporary files and another 70 MB if you save the master.

1. Choose **Projects**. Select both copies of Sunroom. One lives in Studio.
2. Choose **Check selected** and export the two projects with their one matched sample. Open the ZIP and check both project paths and the single shared Glass.wav.
3. Under **All files**, open **Exports** and download Sunroom.wav. The file contains four minutes of near silence, a marker in the last frame and a trailing ID3 chunk. A browser download can start before it finishes. Check the browser's download list.
4. Press Ctrl+C in the terminal to close the preview. It also closes after 15 minutes. Files saved by the browser remain. Restart the preview for a fresh pairing code.

The project fixtures only exercise reference matching. They cannot open in Maschine. The sample check recognizes a limited set of paths and can miss external content and plug-ins. It reads each distinct matched sample to check its contents, then checks it again during export. If a file changes, check samples again before retrying. A successful copy does not establish playability.

## Scope for review

The browser, paired session and file handler are the Alpha 2 candidate sources. The test host binds only to IPv4 loopback and maps requests to a fixed set of generated fixtures. The physical panel, private launcher and device configuration are excluded. This branch leaves the existing starter and its limits unchanged.

The large download path accepts completed stereo PCM24 WAVs at 48 kHz directly under Maschine 2 Exports, above 64 MiB through 128 MiB. It accepts a plain file or one trailing ID3 chunk. The session must be paired and the single-use download ticket must still be valid. Ordinary file reads stay capped at 64 MiB. This feature does not start a render or establish whether another program has finished writing a WAV.

Run `python -I -B alpha2/test_downloads.py` for the loopback tests. They check download identity, session revocation, ticket reuse, the ordinary file limit, sample changes and WAV structure. Use `python -I -B tools/dev.py check` for the full project checks.
