# The photo form

This is the wording and setup for the UBC photo submission form, created on 2026-12-27.

## Title

Send a photo of UBC

## Description

UBC Rewind is a 3D copy of UBC's Vancouver campus that you walk around in your browser. Your photos and videos help us make the buildings look like the real ones. Old photos are welcome too.

Please don't send photos of private homes, or of people who haven't said yes. Photos can carry the place they were taken, and we use that only to find the right spot.

UBC Rewind is unofficial and isn't run by UBC.

## Questions

| # | Question | Type | Required | Choices |
| --- | --- | --- | --- | --- |
| 1 | Add your photos or videos | File upload | Yes | Images and video only, up to 10 files, 100 MB each |
| 2 | Which building or place is it? | Short answer | Yes | |
| 3 | What does it show? | Checkboxes | Yes | The outside of a building · Part of a wall, up close · A room or hallway inside · A video tour of the inside · Somewhere outdoors · Other |
| 4 | When was it taken? | Multiple choice | Yes | In the last year · Earlier in the 2020s · 2010s · 2000s · 1990s · Before 1990 · I'm not sure |
| 5 | Can we use it? | Checkboxes | Yes | I took this, or I have permission to share it, and UBC Rewind can use it in the game |
| 6 | What name should we credit? (optional) | Short answer | No | |
| 7 | Anything else, like which side or floor? (optional) | Paragraph | No | |

## Good to know

- **A file upload question makes people sign in to Google.** Anyone without a Google account can't send a photo this way.
- **The files land in the Google Drive of whoever made the form**, and use up its storage. The form stops accepting files at 1 GB in total. You can raise that limit in its settings.
- **Keep the answers and the Drive folder private.** Google records the name and email of everyone who uploads, even when they leave the credit empty.

## In the game

Set `PHOTO_FORM` in `public/lib.js` to the form’s link. Leave it empty to hide the button.
