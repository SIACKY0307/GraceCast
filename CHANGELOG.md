# Changelog

All notable changes to GraceCast are listed here.

## 1.2.0 - 2026-12-22

### New features

- Right-click a slide in the Preview tab to edit that slide's text or change its background.
- The song and presentation editors show an **Update** button after any change. Update saves the item and refreshes it in the schedule, without adding it again.
- Drag a media file onto a preview slide. A message asks whether to use that file as the background for that slide.
- Feedback, next to Hide hints and Show hints, opens a form to report a bug or suggest a feature. Send opens a public issue on the GraceCast GitHub repository, where the community can discuss it.

### Changes

- Themes has only two choices: Songs and Scriptures.
- Hide hints and Show hints are in the top title bar.
- The operator window uses a quieter control style: neutral surfaces, compact buttons, and tighter corners. The schedule, preview, live, and library layout stays the same, and the projector slides are unchanged.
- The schedule header no longer has a service dropdown.
- The schedule name is a visible text box, including when it is empty. The placeholder is `Schedule name`.
- Version is now 1.2.0.
- The Windows setup is `GraceCast Setup 1.2.0.exe`.

### Bugs fixed

- Duplicate themes could not be deleted. Extra theme copies are removed, and only the Songs and Scriptures themes remain.

## 1.1.0 - 2026-12-20

### New features

- Scriptures tab has a **+** button to add another Bible.
- Import a Bible from a free online list, including public-domain and freely licensed versions.
- Import a local Bible file in XML (Zefania, OSIS, EasyWorship XML, OpenSong) or JSON (GraceCast, FreeShow).
- Imported Bibles stay on this computer, can be selected for lookup, and can be removed.

### Changes

- Version is now 1.1.0.
- Scripture version buttons share the same width, including imported Bibles.
- The Windows setup is `GraceCast Setup 1.1.0.exe`.

### Bugs fixed

- The title-bar logo showed as a broken image in the packaged desktop app.
- Closing the operator window left the live output window running in the background. Closing GraceCast now also closes the live window and quits the app.
- Imported Bible files that start at a later chapter, such as John 3, now keep the correct chapter and verse numbers.

## 1.0.0 - 2026-12-18

### New features

- First GraceCast release for Windows.
- Operator screen and separate live output window for lyrics, scripture, announcements, images, and video.
- Offline King James Version and American Standard Version lookup.
- Songs, media library, themes, slide animations, alerts, timers, and `.gc` schedule files.
