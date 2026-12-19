# Maschwing roadmap

Maschine is the place to play and compose. Maschwing should make the jobs around it easier. Start with a real task like getting files off the card without interrupting playback, locating the right preset or figuring out which samples a project needs.

## Next community milestone

Take a beat home without pulling the card. Open the browser, find the right project, review the files travelling with it and verify the downloaded copy. The development preview lets you try this on a simulated card and compare two real folders on your computer. [Try the local comparison](examples/community/index.html). The hardware download remains Alpha 1.

1. **Return to the same bookmark.** Keep the landing page locked until the owner pairs at the instrument. Reconnect after expiry without restarting from a computer. Check two browsers, END, STOP, Wi-Fi changes, reboot and idle audio load on real hardware. The display QR is a design study.
2. **Keep a second copy.** Preview what changed since the last checked copy. Bring down new recordings and changed files, preserve both versions, and resume interrupted transfers after re-pairing. Start with one-way copies. Keep source deletions out of sync. Test a replacement card and two instruments with identically named projects.
3. **Know what recovery covers.** Document which files a card copy preserves and what still requires installation or activation. Demonstrate restoration on spare media before promising recovery. Measure USB storage separately. Explore a shared studio library after local verification works.
4. **Move a session into a DAW.** Start by taking a set of exported stems to the computer. Check their names, start positions and timing in a real session. Live multitrack audio is a research question.

These are proposed workflows. No background synchronization, direct network-drive access, project rewriting or boot installer ships with the preview.

## What comes first

A project is missing from the Maschine browser. Can the owner find its files, save a copy to a computer and check it before considering a reset? That is the first end-to-end test. Keep it usable with MCP off.

| Priority | Musician's task | How to demonstrate it |
| --- | --- | --- |
| 1. Find and check | Find a project or preset by name, date and folder. Check free space, readable folders and the scope of the last scan. | Locate a saved project outside the recent list. A partial scan or unavailable folder must stay visible as a limitation. Keep the original files untouched. |
| 2. Take a project home | Download a dedicated project folder, check the extracted files, then open it on a computer. | Check paths and bytes, account for missing or changed files and listen to the reopened project. Call this a copy until recovery to a fresh destination on the unit has been demonstrated. |
| 3. Explain missing content | Separate a missing file, a library listing problem and an unfinished download. Show what a reset would remove. | Compare a known product with what the owner sees. An active download or an unmatched count alone cannot establish a failed install. |
| 4. Check project dependencies | Identify sample or plug-in issues that Maschine reports for the loaded project. | Verify the tool schemas and compare results against a disposable project with known sounds. List unresolved references separately from files included in a ZIP. |
| 5. Diagnose a plug-in | Read a complete discovery error or inspect package compatibility locally. | Confirm the error is actually available. Keep installation and execution outside the file browser. |

### Screensavers for the first major version

Give musicians one place to personalize an idle instrument. Start with Tile Drift. Show the saved look beside the preview, let people adjust motion, speed and lights, then offer explicit apply, verified readback and undo. One owner tested configurable Tile Drift and on-device Manager pairing on a single instrument. The public preview simulates the editor offline. Installer compatibility and recovery still need testing.

Before including a design, check idle load during playback, wake and restoration of controls, safe fallback after a missing preset and recovery to the previous design. A personal photo workflow needs local cropping, metadata removal, a tested transfer and rollback. Keep the general library read-only. A settings session must authorize the specific design and accept only validated options. Do not accept executable themes from the browser.

### Navigation direction

Keep **Sounds** for finding and auditioning samples and presets, **Projects** for copies and comparisons, **Files** for folder navigation and **Instrument** for the two displays and a manual **Check now**. These are design targets. Ship each workflow as it becomes useful. Keep creative experiments and playable simulators separate from the product roadmap.

### Health checks

Show when each fact was measured and what could be checked. The service sees a read-only view of selected folders. A successful read cannot establish that Maschine can write, that the card is healthy or that the library index is complete. Show unknown values explicitly. Avoid a health score. Show a copy's verification time only when a receipt belongs to this unit and project.

Use the current file service for basic checks. For optional diagnostics, first inspect the actual tool schemas in an authorized session. Assess `list_products` and `get_product_tasks` for install state, `list_browser_products` for the visible library, `get_performance` for playback measurements and `list_custom_vsts` for plug-in diagnostics. Verify each result on the instrument before adding a fixed read action. Keep browser-supplied MCP commands out of the service. Leave the Downloads folder outside the music browser. A future bounded diagnostic can report likely package leftovers after checking for active tasks.

### What shaped this order

Community discussions about [card errors](https://community.native-instruments.com/discussion/51968), [missing libraries](https://community.native-instruments.com/discussion/12046), [file management](https://community.native-instruments.com/discussion/9632/maschine-plus-project-file-management), [subfolders](https://community.native-instruments.com/discussion/36250/maschine-user-samples-management) and [plug-in discovery](https://community.native-instruments.com/discussion/52487) informed these tests. Reports include workarounds, questions and older firmware. Reproduce symptoms before recommending a remedy. See [NI's failed download guidance](https://support.native-instruments.com/support/solutions/articles/69000879579-maschine-maschine-download-fails).

## Resource budget

Use the instrument for the music. The browser draws the UI and waveforms, decodes previews, processes photos and builds ZIPs. No cloud assets, external fonts, background indexer or periodic device status polling. Search runs on submit. A selection change cancels the previous preview request. The optional mirror starts on demand, defaults to five seconds between completed requests and pauses outside its view. The browser pauses screen animation when hidden.

Keep visible focus, generous touch targets and reduced-motion behavior. References include [W3C target guidance](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) and [page visibility](https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API). Check the first screen on actual touch devices before release.

For a hardware comparison, record a baseline with Maschwing off and a saved, representative project playing. Repeat with the idle browser, a search, an audition, a download and optional snapshots at five seconds. Record underruns, CPU peaks, response time and service memory for each case. Stop at the first audio glitch. Keep shorter mirror intervals experimental until measurements support them.

## In the draft

The [device browser](device/README.md) finds files, auditions audio and collects a set across folders. Review shows the full selection before download and offers a choice of library paths or flat numbered files. Project handoff packages a dedicated folder and compares the included files by content across versions. The optional mirror requests still images of both screens. The [hardware report](device/README.md#hardware-test) covers an earlier build. The remaining paths need independent hardware reports.

## How to test project awareness

Use a saved test project with a written list of pad assignments and original audio. Include a sample from another folder, a recording, two different files with the same name, a multi-zone sound and an unused WAV beside the project. Keep the original unchanged.

1. Record the files actually referenced and their pad or zone assignments while building the test project. Record what is simply in the folder separately.
2. Inspect the schemas for `get_location_issues`, `get_project`, `get_sampler` and `get_content_paths` in an authorized session. Check whether they expose original paths and which project they describe. Never load another project silently.
3. On a disposable copy, record what Maschine reports with all references available and with one known missing sample. An empty issue list cannot tell us which healthy files are used.
4. Compare an offline reader against the known assignments, including the unused file. Compare its missing-file results with Maschine separately. Report unknowns when a plug-in or format obscures a dependency. Keep offline work read-only. No automatic relinking.
5. Use [NI's Save As workflow](https://docs.native-instruments.com/online-guides/maschine-plus-manual/en/working-with-maschine-) on a separate copy to check what is collected. Record the actual layout and reopen it on the destination. Only consider a move preview after checking every affected project and testing recovery.

## Access and transfers

The private trial displayed a code on the instrument and accepted it in a browser. Verify the on-device prompt, expiry and revocation before relying on it. A pairing code cannot secure plain HTTP or NI's independent MCP endpoint. Keep MCP optional and short-lived. The mirror is manual by default.

The [local inbox rehearsal](inbox/README.md) can proceed in parallel on synthetic data. The first planned device write is a new WAV batch in a fresh Maschwing Imports folder. Require explicit opt-in, authenticated encrypted transport, a separate restricted writer, a destination preview, verified readback and a receipt. Test on spare media before use. Keep operating system files, plug-ins and executable resources out of that writer. Hold rename, move and delete operations until dependencies and recovery are understood.

## Wi-Fi first

A successful round trip means opening a saved project on the other system, editing a copy and bringing it back without losing the previous version. Test a real Maschine+ → Windows → Maschine+ round trip and repeat on macOS. Today the instrument side is read-only. Verify a package can reopen on desktop before building the return path. Start return transfers with a separately enabled inbox, explicit destination preview and new names. Confirm the target unit and available space, verify bytes after transfer and retain the earlier copy. No silent overwrite, deletion or last-write-wins sync.

Only propose synchronization after a shared baseline exists. Track each version independently and offer a three-way comparison against the last verified handoff. Surface simultaneous changes as conflicts, retain both copies and let the musician decide. Treat project files as opaque. Preserve the relationship between each project and its samples.

## How to help

- **Musicians** can time a familiar task, describe where they lost their place and report device, browser and firmware versions. Keep private session links, user content and screenshots out of issues.
- **Developers** can run the [offline checks](AGENTS.md), build one workflow using original material and propose tests in an issue. Use `python -I -B tools/preview.py` to exercise the actual HTTP handler with synthetic data and test bars on loopback. Use `python -I -B tools/pack_demo.py` for a portable demo. Check [contribution and licensing status](README.md#join-in) first.
- **Reviewers** should check phone portrait, tablet landscape, keyboard navigation, long names, connection loss and audio continuity. Distinguish desktop emulation from Safari or physical instrument evidence. Keep hardware tests separate from automatic checks.

A workflow is ready when a new user can finish it, recover from interruption and tell where their changes went. Avoid empty navigation items for future features.
