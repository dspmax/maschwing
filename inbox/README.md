# Import WAVs in a temporary library

From the source root, run `python -I -B tools/dev.py inbox` with Python 3.11 or later. Use python3 on macOS or Linux. Open the private loopback link in a browser on this computer. Use generated WAVs for rehearsal. The instrument stays disconnected.

1. Choose **Import WAVs** in the library. Drop or pick up to 16 WAVs, or choose **Try a drum kit**. Play previews and review the filenames, total size, available space and generated destination. The rehearsal accepts mono or stereo 16/24-bit PCM WAVs up to 16 MiB each.
2. A repeated portable name blocks confirmation until you remove one entry. Invalid WAVs are marked skipped. Only metadata goes to the local service during review. Choose **Confirm import** to send the ready files one at a time. The review expires after three minutes.
3. If interrupted, choose **Recheck** in the same tab. A lost reply can mean a file arrived. Previously verified matches are skipped. Check what remains before confirming again. No automatic retry.
4. **Save receipt** downloads a private record of names, sizes and SHA-256 hashes. **Open imported sounds** takes you to the ordinary player and downloads. **New batch** starts a fresh destination, leaving earlier batches alone.
5. Refresh in the same tab and open **Maschwing Imports** to revisit saved batches. The rehearsal keeps its private key in session storage for reload. If storage is disabled, reopen the original link. Refresh loses the selection and transfer review. Recheck before refreshing. Use one tab per rehearsal. A second review can invalidate pending tickets.
6. Close the dialog and choose **End session** to discard all temporary batches. Normal exit or the 30-minute timeout also clears the session folder. A forced process termination can leave temporary files.

Only this loopback rehearsal includes the inbox UI and endpoints. The ordinary offline demo still imports into memory. The device service stays read-only. Web Crypto on loopback establishes no support for HTTP over a LAN. Pairing, authenticated encrypted transport and publication on actual media need separate design and tests. The rehearsal has a shared session limit of 64 MiB and 128 verified files.

## Implementation limits

Single local writer, sequential requests, private temporary folder, 32 MiB disk reserve and no configurable target. Each staged file is flushed, reopened, hashed and checked as PCM before publication. Windows uses same-folder rename with refusal on an existing name. On Linux, [renameat2 with RENAME_NOREPLACE](https://man7.org/linux/man-pages/man2/rename.2.html) uses one directory descriptor followed by directory sync. Other POSIX hosts use exclusive creation of a hard link. Unsupported publication fails closed. No copy-over fallback. Name checks use NFC and uppercase for conservative comparisons.

If directory sync fails after a rename, existing tickets expire. A manual recheck rebuilds the in-memory index by checking the files again. Readback verifies currently visible bytes. It cannot establish durability after power loss. The isolated tests also reopen the same temporary folder after losing the writer state, ignoring unfinished staging files. Ending the browser session still discards that folder.

There is no shared network listener, SD adapter, shell, recovery across sessions or device upload route. Before hardware work, separately test exFAT no-replacement semantics, mount identity, storage mode transitions, stale file handles, power loss, resource limits during playback and authenticated transport. A remote HTTP origin also needs a different hashing plan. Keep the read-only service separate. Never point this rehearsal at a real card.
