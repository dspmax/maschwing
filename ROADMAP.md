# Maschwing roadmap

A useful session starts with a sound and ends with something a musician can keep. One example is finding a neglected snare on the card, hearing it in a groove and taking the groove into a DAW. Keep the instrument playing while the phone handles the fiddly work.

## What shaped this order

Musicians describe [sorting sample packs](https://community.native-instruments.com/discussion/9632/maschine-plus-project-file-management), [navigating subfolders](https://community.native-instruments.com/discussion/36250/maschine-user-samples-management), [moving patterns to a DAW](https://community.native-instruments.com/discussion/33829/how-to-export-midi-of-a-pattern-in-stand-alone-mode) and [mapping controls](https://community.native-instruments.com/discussion/9689/map-an-external-midi-controller-to-a-macro-in-maschine-plus-standalone). These examples are design inputs, not a popularity survey. Some discussions predate NativeOS 2.4.0. Reproduce each issue on current firmware before planning a workaround.

## In the draft

The [device browser](device/README.md) finds files, auditions audio and collects a set across folders. Beat sketch turns a sample into a playable pattern with MIDI and WAV export. The optional mirror requests still images of both screens. The [hardware report](device/README.md#hardware-test) covers an earlier build. The remaining paths need independent hardware reports.

## Next decisions in priority order

| Outcome | First useful version | Evidence before expanding access |
| --- | --- | --- |
| Bring sounds to the card safely | A dedicated, explicitly enabled inbox for new WAVs. Show source, free space, destination, conflicts and progress. Verify the saved bytes before offering a receipt. | Test short writes, Wi-Fi loss, duplicate names, full disk, storage mode and card removal with synthetic data. Use a separate, narrowly scoped writer. Keep browsing read-only. |
| Organize presets and projects | User tags, shortlist and a portable manifest. Preview a copy plan that includes known samples and flags unresolved references. Start with copies. | Demonstrate a restored project loading on a second unit. Unknown dependencies block moves. No automatic deletion or overwrites. |
| Play from an iPad | Show the selected sound, parameter names, ranges, units and values. Build eight large touch controls with fine movement, reset and a snapshot for A/B comparison. Start with a simulated plug-in. | Check a real instrument read-only first. Require a separate opt-in for changes, check the selected target before every change, rate-limit updates, read back values and disarm on disconnect. |
| Exchange longer patterns | Add a piano roll, bars, channel selection, note mapping and a preview of skipped events. Keep the original MIDI intact. | Test timing, velocity, swing and long notes in multiple DAWs. Any future hardware send should create a new pattern after preview and explicit confirmation. |
| Add a plug-in | Show compatible versions, publisher, license, checksum, measured CPU and rollback steps. Start with an offline package inspector and manual installation guide. | Validate Linux x86-64 VST3 bundles on an isolated test host. Require independent hardware evidence. Keep executable installation outside the music browser. |

The [NI Lab guide](https://docs.native-instruments.com/online-guides/maschine-plus-manual/en/maschine-plus-lab) describes parameter discovery and changes. The proposed touch controls use those values. A third-party plug-in's desktop graphical interface is outside this plan. See [Schwung](https://github.com/charlesvestal/schwung) for the community model that inspired this project.

## How to help

- **Musicians** can time a familiar task, describe where they lost their place and report device, browser and firmware versions. Keep private session links, user content and screenshots out of issues.
- **Developers** can run the [offline checks](AGENTS.md), build one workflow using original material and propose tests in an issue. Use `python -I -B tools/preview.py` to exercise the actual HTTP handler with synthetic data and test bars on loopback. Use `python -I -B tools/pack_demo.py` for a portable demo. Check [contribution and licensing status](README.md#join-in) first.
- **Reviewers** should check phone portrait, tablet landscape, keyboard navigation, long names, connection loss and audio continuity. Distinguish desktop emulation from Safari or physical instrument evidence. Keep hardware tests separate from automatic checks.

A workflow is ready when a new user can finish it, recover from interruption and tell where their changes went. Avoid empty navigation items for future features.
