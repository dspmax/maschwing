# Build a Maschine+ workflow simulator

## First milestone

A musician on a laptop can search an imaginary SD card, audition an original kick through the laptop's speakers, load it onto a pad and see the assignment on a pair of simulated displays. No instrument, service account or network required.

The existing [demo](web/index.html) covers search, WAV preview, download and in-memory imports. Beat sketch also supports four assigned sounds, MIDI round trips and WAV rendering. The full virtual panel is proposed work. This is a workflow simulator. It does not run firmware, emulate a CPU or reproduce NI's proprietary audio engine.

## Suggested first contribution

Add a **Simulator** tab available only when demoCard is present. Keep the device deployment free of simulator code. Build an original front panel with a 4 by 4 pad grid, eight assignable encoders and two 480 by 272 display surfaces. Add keyboard and pointer input with visible focus, velocity and a stop-all action. Use synthetic samples from web/demo.js, user-triggered Web Audio and a pure state reducer so tests can run without speakers. Avoid reproducing the manufacturer's artwork.

Keep the model separate from rendering. A useful first test loads the synthetic Low Kick on pad 1, triggers it, stops it, switches banks and returns to the same assignment. Include missing-file, unsupported format and unavailable-audio cases. Later tests could simulate card removal or a second instrument entirely offline.

## Browser contract

web/app.js calls an asynchronous adapter with (operation, path, query, optionalFile). Path is an array of components, starting at a virtual music root. List returns rows with path, dir and size, plus a partial flag. File returns a Blob. Upload is exclusive to the in-memory demo. The device accepts JSON POSTs with path and q only, authenticated by a per-session header. Never supply production keys to a simulator. End closes the device session. There is no hardware control route.

The Windows bridge and the opt-in --mirror device session can request a real screenshot via MCP on an authorized unit. Screen capture is a separate feature. Do not enable MCP for the simulator or check captured screens into this repository.

## Primary references

- [NI Maschine Plus Lab](https://docs.native-instruments.com/online-guides/maschine-plus-manual/en/maschine-plus-lab) covers developer features, SDK, Custom Resources, MCP tools, examples and licensing.
- [NI system documentation](https://docs.native-instruments.com/online-guides/maschine-plus-manual/en/the-maschine-plus-system) covers mounts, users, hardware, displays, watchdog and service lifecycle.
- [NI browser workflow](https://docs.native-instruments.com/online-guides/maschine-plus-manual/en/using-the-browser) describes user-facing navigation.
- [NI SDK examples](https://github.com/NativeInstruments/maschine-plus-sdk-examples) document plug-in development. The separate [NI tooling repository](https://github.com/NativeInstruments/claude) contains developer guidance.
- [Schwung for Move](https://github.com/charlesvestal/schwung) inspired the community approach. Maschwing is independent.

NI distinguishes the example additions and the underlying Maschine files. Leave built-in and modified proprietary files on the owner's equipment. Use links and original fixtures here. Keep personal projects separate from employer work and follow the policies that apply to your tools and computer.

## Starter prompt for another coding session

> Read AGENTS.md, README.md, CONTRIBUTING.md and SIMULATOR.md. Run the offline checks and summarize current coverage. Implement the smallest offline-only pad assignment and playback prototype under web/, using original visuals and generated samples. Include reducer tests and keyboard access. Do not connect to hardware, add a device endpoint, import vendor assets or publish anything. Report what ran, what is simulated and what still requires hardware.

## Parked experiment

Beat sketch is available only in the offline demo. Choose a short WAV, **Use in beat** and **Play** to hear a local groove. Shape a sound, try soft hits and export MIDI or WAV. No hardware pattern or clip is created. See the [native pattern milestone](ROADMAP.md#when-to-revisit-sequencing) before expanding this experiment.
