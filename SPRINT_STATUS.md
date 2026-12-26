# Sprint status

Last updated: 26 December 2026. Work is on local `main`; nothing has been pushed or deployed.

## Health

The game is playable from the title screen through full days, saving and the after-hours shop.

| Check | Start of sprint | Now |
| --- | --- | --- |
| Type check (`npm run lint`) | clean | clean |
| Tests (`npm test`) | 166 / 166 | 138 / 138 |
| Production build (`npm run build`) | not measured | passes |

There are fewer tests because the ones for the deleted 3D and decoration code went with it. 7 new tests were added.

## Working systems (checked in the running game)

- Full loop: order, prepare, serve, reaction, pay, next customer, day-end receipt, shop, next day
- Classic Fuchka and Doi Fuchka, both served to a Perfect result
- Customer patience running out, wrong-order feedback, tips and daily costs
- Kitchen helpers, recipe book, MyPad, garden opening on Day 10, pause and settings screens
- Autosave and resume, including a half-made plate
- All 16 season and time-of-day combinations, plus the missing-image fallback
- Touch tap and drag at phone-landscape size

## Fixed

- Shift got stuck forever if the page was reloaded while a customer was reacting or leaving
- Doi Fuchka: taps on the top-middle shell were ignored, because a hidden tok-bowl zone covered it
- Shell Helper: a tap between shells added one the customer had not ordered
- Taka sign now uses a font that contains it
- Overlaps on the day-end receipt and shop price buttons
- Test-only URL options (free money, skip days) no longer work in production builds

## Added

- Painted seasonal dining rooms with crossfades and fallbacks
- Modern counter (terrazzo top, brass trim, teal ribbed front) with a garland and centrepiece for each season
- Order ticket opens by itself on Day 1 while tutorial hints are on
- "Turn your phone sideways" hint on upright phones

## Removed at the owner's request

- Decoration button, decorating screen and Decorations shop tab
- 2.5D and 3D code and the `three` dependency (still on `origin/archive/task-017-renderer`)
- "Interior Stylist" achievement, which could no longer be earned

## Outstanding

1. **Artwork:** Spring Morning and Winter Morning are missing. The same season's afternoon is shown.
2. **Artwork:** window signs read "Nice Pani Puri / Amazing Pani Puri", not Fuchka.
3. **Real devices:** not tested on a physical phone or in Safari. Frame rate not measured.
4. **Download size:** the build folder is 580 MB, including old interior and exterior art the game no longer uses. Needs a decision before deleting. Players only download what they need.
5. **Balance:** a fast, near-perfect player netted about 13.5 and 19.3 taka on Days 1 and 2; the economy notes expect 25 to 42. Left unchanged, since two days is thin evidence.
6. **Dormant code:** decoration prices and purchase rules remain because old saves and the economy simulator use them. No screen reaches them.

## Decisions

- `Winter_Afternoon_c59f1804` was not used: it duplicates Winter Afternoon with a garbled sign.
- Old saves with a customised room still load; the room choice is ignored.
- The original JPG folder is left untracked and untouched.

## Commands

```bash
npm install
npm run dev       # http://localhost:3000
npm run lint
npm test
npm run build
npm run preview   # production build on http://localhost:3000
```
