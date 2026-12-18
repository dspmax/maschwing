# Maschwing · Start here

Browse and download music from Maschine+ over Wi-Fi. Your computer starts a private 30-minute session. Then use a browser on your Mac, PC, Linux computer, phone or tablet. No desktop app or Python installation. No SD card removal or USB Storage.

**Experimental, read-only.** This build checks for NativeOS 2.4.0 and an exFAT card. Save your project and back up the card first. Test with one instrument on private Wi-Fi. Read the included safety notice. SSH gives administrator access. Start only a copy you trust.

## 1. Set up Maschine+ once

- Connect Maschine+ and your computer to the same trusted network. Leave the card in and USB Storage off.
- Go to **SETTINGS → SYSTEM → ADVANCED** (Button 2). If locked, read NI's warning before deciding. **Unlocking is permanent** and enables USB boot. Skip this step if already unlocked.
- Select **SSH Access** with the 4-D encoder. Switch it on with Button 5. Note the password shown once on the right screen. Browsing needs no other advanced feature.
- On the computer, open Terminal or Windows PowerShell. Use the command below to check the device instructions. On first connection verify the SSH fingerprint against a trusted record for your unit before accepting. If you cannot verify it or see a changed-key warning, stop. Type the password only at the SSH prompt. It stays invisible while you type.

~~~sh
ssh -F none root@maschine-plus.local cat /AGENTS.md
~~~

Read the instructions it displays. Repeat this pairing check for each new computer. If you have multiple units, use just one for this test.

## 2. Start a session

Extract the entire Maschwing-Start ZIP. Keep the files together. Enable SSH Access if you switched it off.

- **Windows** · Double-click **Start-Maschwing.cmd**.
- **Mac or Linux** · Open Terminal, type `sh ` including the space, drag **Start-Maschwing.sh** into the terminal and press Return. Or run `sh Start-Maschwing.sh` from the extracted folder.

Enter the Maschine+ password at the SSH prompt if asked. The launcher runs the temporary service on Maschine+ and prints a private link. No permanent install. If the computer reports that ssh is missing, it needs an OpenSSH client.

## 3. Open the link

Open the **complete link** in your browser. Keep the part after #. To use a phone or tablet on the same network, open the same private link there. Keep it out of public posts and screenshots. The connection is unencrypted HTTP.

Try searching for a sample, audition it and download a copy. You can close the terminal once the link appears. The link works for this session only. If you refresh, open the original link again.

## Finish

Select **End session** in the browser, then turn off **SSH Access** on Maschine+. Closing the tab alone leaves the session running until timeout. For another session, repeat steps 2 and 3.

If the unit cannot be found, check that only one Maschine+ is on this network and that local devices can see each other. If no music appears, check for a supported music folder such as Samples or Projects. Do not change the card format to troubleshoot.

[NI's setup and unlock guide](https://docs.native-instruments.com/online-guides/maschine-plus-manual/en/maschine-plus-lab) · [Project](https://github.com/dspmax/maschwing)
