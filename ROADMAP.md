# Maschwing roadmap

Maschine is the place to play and compose. Maschwing should make the jobs around it easier. Start with a real task like getting files off the card without interrupting playback, locating the right preset or figuring out which samples a project needs.

## Interaction principles

Keep hands on Maschine for playing and recording. Let the companion handle finding, comparing, preparing and exporting. Keep controls with the sound they affect. Show the current instrument, selected sound and destination before a change. A phone should put the most useful touch targets in reach. A tablet should keep the relevant display and controls together. A computer should support keyboard navigation and batch work. Test a complete musical task before adding another tab.

The next milestone is a verified remote session. Find an old project across folders, inspect its folder, locate two identically named user presets, save a private collection and reopen it after a change. Keep both displays available throughout library navigation. Measure scan time and playback impact on a designated test unit. Check stale results after reconnection. Defer Move integration, sampling, sequencing and new creative tools until these tasks work reliably on hardware.

## What shaped this order

Musicians describe [sorting sample packs](https://community.native-instruments.com/discussion/9632/maschine-plus-project-file-management), [navigating subfolders](https://community.native-instruments.com/discussion/36250/maschine-user-samples-management), [moving patterns to a DAW](https://community.native-instruments.com/discussion/33829/how-to-export-midi-of-a-pattern-in-stand-alone-mode) and [mapping controls](https://community.native-instruments.com/discussion/9689/map-an-external-midi-controller-to-a-macro-in-maschine-plus-standalone). These examples are design inputs, not a popularity survey. Some discussions predate NativeOS 2.4.0. Reproduce each issue on current firmware before planning a workaround.

## Resource budget

Use the instrument for the music. The browser draws the UI and waveforms, decodes previews, processes photos and builds ZIPs. No cloud assets, external fonts, background indexer or periodic device status polling. All files searches on submit. Projects and Presets filter a shared in-tab scan as you type. A selection change cancels the previous preview request. The optional mirror starts on demand, defaults to five seconds between completed requests and pauses outside its view. The browser pauses screen animation when hidden.

Keep visible focus, generous touch targets and reduced-motion behavior. References include [W3C target guidance](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) and [page visibility](https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API). Check the first screen on actual touch devices before release.

For a hardware comparison, record a baseline with Maschwing off and a saved, representative project playing. Repeat with the idle browser, a search, an audition, a download and optional snapshots at five seconds. Record underruns, CPU peaks, response time and service memory for each case. Stop at the first audio glitch. Keep shorter mirror intervals experimental until measurements support them.

## In the draft

The [device browser](device/README.md) finds files, auditions audio and collects a set across folders. Review shows the full selection before download and offers a choice of library paths or flat numbered files. Project handoff packages a dedicated folder and compares the included files by content across versions. The optional mirror requests still images of both screens. The [hardware report](device/README.md#hardware-test) covers an earlier build. The remaining paths need independent hardware reports.

## Next decisions in priority order

| Outcome | First useful version | Evidence before expanding access |
| --- | --- | --- |
| Bring sounds to the card safely | A dedicated, explicitly enabled inbox for new WAVs. Show source, free space, destination, conflicts and progress. Verify the saved bytes before offering a receipt. | Test short writes, Wi-Fi loss, duplicate names, full disk, storage mode and card removal with synthetic data. Use a separate, narrowly scoped writer. Keep browsing read-only. |
| Organize presets and projects | User tags, shortlist and a portable manifest. Preview a copy plan that includes known samples and flags unresolved references. Start with copies. | Demonstrate a restored project loading on a second unit. Unknown dependencies block moves. No automatic deletion or overwrites. |
| Play from an iPad | Show the selected sound, parameter names, ranges, units and values. Build eight large touch controls with fine movement, reset and a snapshot for A/B comparison. Start with a simulated plug-in. | Check a real instrument read-only first. Require a separate opt-in for changes, check the selected target before every change, rate-limit updates, read back values and disarm on disconnect. |
| Add a plug-in | Show compatible versions, publisher, license, checksum, measured CPU and rollback steps. Start with an offline package inspector and manual installation guide. | Validate Linux x86-64 VST3 bundles on an isolated test host. Require independent hardware evidence. Keep executable installation outside the music browser. |

The [NI Lab guide](https://docs.native-instruments.com/online-guides/maschine-plus-manual/en/maschine-plus-lab) describes parameter discovery and changes. The proposed touch controls use those values. A third-party plug-in's desktop graphical interface is outside this plan. See [Schwung](https://github.com/charlesvestal/schwung) for the community model that inspired this project.

## Wi-Fi first

A successful round trip means opening a saved project on the other system, editing a copy and bringing it back without losing the previous version. Test a real Maschine+ → Windows → Maschine+ round trip and repeat on macOS. Today the instrument side is read-only. Verify a package can reopen on desktop before building the return path. Start return transfers with a separately enabled inbox, explicit destination preview and new names. Confirm the target unit and available space, verify bytes after transfer and retain the earlier copy. No silent overwrite, deletion or last-write-wins sync.

Only propose synchronization after a shared baseline exists. Track each version independently and offer a three-way comparison against the last verified handoff. Surface simultaneous changes as conflicts, retain both copies and let the musician decide. Treat project files as opaque. Preserve the relationship between each project and its samples.

## Utilities that fit a music session

**Tile Drift** is a browser prototype under Utilities. A local photo becomes two sliding puzzles. The asset ZIP contains numbered left and right PNGs and a JSON plan. Each side starts in row-major order with the bottom right position empty. Each zero-based slide names the tile position entering the empty space. Reverse the recorded swaps to solve, restore the missing tile and hold the image. The target for a future Lua page is to animate pre-cut tiles, wake on input and coexist with Swarm. Test registration, memory and audio continuity on a spare Custom Resources export before offering installation. This build has no device adapter for Tile Drift.

**Deployment** should show a proposed change list, compatibility and required permissions before acting. Separate artwork and presets from executable packages. Use versioned staging and a restore point for each existing custom resource. Test rollback while preserving unrelated changes, including current screensavers. Keep executable delivery separate from the browser's read-only service.

**Listen and sample** should start with browser playback of a direct radio stream or a musician's own source. Test format support, network interruptions, buffering and independent level control. Explore recording only with material the user can lawfully sample and permission from the source. Preview edits on local copies first. Treat a full instrument-hosted browser, video playback and access to a hardware sampling input as distinct feasibility experiments. No audio routing from a browser into Maschine has been demonstrated here.

## Ideas parked behind reliable transfers

**Network sound sources.** Prototype a source adapter with a name, supported formats, open, stop, buffering status and a bounded stream of audio. Start with a musician's own HTTP source on a trusted network. Explore radio and additional protocols separately. Keep network decoding away from the audio callback, bound memory, handle dropouts and test capture rights and routing. Do not expose a generic URL fetcher from the instrument.

**Retrospective playing.** Investigate an opt-in rolling buffer of recent pad events with timing, velocity and transport context. Offer a preview and commit to a new pattern only on request. Explore audio separately using a visible, bounded memory buffer with clear, disarm and explicit export. No unattended recording, persistent history or continuous SD writes. Measure CPU use, timing and dropouts before considering a hardware trial.

## When to revisit sequencing

Park the standalone sequencer under Offline experiments. It earns a place on the instrument when the musician can send an idea into the intended project as a new native pattern and keep working on Maschine.

The [NI tool list](https://docs.native-instruments.com/online-guides/maschine-plus-manual/en/maschine-plus-lab) documents `create_pattern`, `add_notes`, `get_notes` and `save_project`. Verify the installed tool schemas on an authorized test unit first. Do not patch binary project files or expose a generic MCP endpoint.

1. Start from a disposable copy. Identify the project, group and exact destination pads. Show the musician the note-to-pad mapping, timing, velocity and pattern length. Recheck the target before acting.
2. With explicit permission, create a separate pattern and read its notes back. Verify existing patterns, clips and scene assignments remain untouched. A timeout requires checking state before any retry.
3. Save the test project on hardware and reopen it. Compare the notes again and play it on the instrument. Validate clips separately. Keep this outside normal library access.

## How to help

- **Musicians** can time a familiar task, describe where they lost their place and report device, browser and firmware versions. Keep private session links, user content and screenshots out of issues.
- **Developers** can run the [offline checks](AGENTS.md), build one workflow using original material and propose tests in an issue. Use `python -I -B tools/preview.py` to exercise the actual HTTP handler with synthetic data and test bars on loopback. Use `python -I -B tools/pack_demo.py` for a portable demo. Check [contribution and licensing status](README.md#join-in) first.
- **Reviewers** should check phone portrait, tablet landscape, keyboard navigation, long names, connection loss and audio continuity. Distinguish desktop emulation from Safari or physical instrument evidence. Keep hardware tests separate from automatic checks.

A workflow is ready when a new user can finish it, recover from interruption and tell where their changes went. Avoid empty navigation items for future features.
