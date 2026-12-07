# Quiet Spaces v0.2.6 — Memory and golden days

## What is Memory?

Memory is a sixth, **non-calendar** section for items you want to remember over time.

- Add a **task** (mark complete/reopen) or **note** (always referenceable).
- Give it a title and optional longer details. Search all items and filter active tasks, notes, or completed tasks.
- Add, edit or delete any item without moving through the journal calendar.
- All content and notification preferences live in `vault.memory` inside Quiet Spaces' **existing encrypted AES-GCM journal vault**, and are included in existing encrypted backups/restore points.
- Existing backups without `memory` open with an empty Memory list, preserving all prior journal and routine data.

## Optional Android local notifications

Memory notifications are separate from the daily skincare/workout reminder toggle. Available schedules:

| Option | How it works |
|---|---|
| No notification | Store the note/task without an alarm |
| In one hour | One-time local notification approximately 1 hour after saving |
| Specific date/time | One-time local notification at a future date/time (can be well beyond 14 days) |
| Daily | Recurring notification at the selected local hour/minute until the item is deleted or a task is completed |

You can set the notification **title** and **message** independently from the Memory item's title and details. If omitted, the app uses `Quiet Spaces` and the item's title. Messages can include personal information and **may appear on the Android lock screen**, so be deliberate with the content.

On Android, saving an item with an active reminder checks notification permissions and requests them only in response to the save action if needed. A denied permission does not discard the item, but the app clearly indicates no notification can be scheduled. Editing, completing/reopening or deleting an item refreshes its local reminder. Completing a task cancels future reminders; reopening it re-enables a still-future or recurring reminder.

The existing `@capacitor/local-notifications` plugin is already installed in the OTA-enabled APK. No cloud service, push-notification server, newly requested native plugin or APK rebuild is required.

**Limitations:** Android may delay inexact alarms due to Doze/battery management. This is a reminder tool, not a guaranteed alarm clock. Past one-time notification events cannot re-fire automatically. Daily alarms are configured using Capacitor's native `on: {hour,minute}` schedule and should persist after the app is closed; actual delivery still requires a device test. Memory reminders are not delivered by the browser/PWA edition. No memory titles, notes or reminders are sent to GitHub or an external service.

## Golden days in Progress

Days appear **golden** when all of these happen on that date:

1. **Journal:** at least some written title or body text (a mood choice alone is not enough).
2. **Skincare/haircare:** all care applications due on that date are marked **Done**, and at least one care item was scheduled.
3. **Exercise:** all moves for the scheduled Strength A/B or yoga session are marked **Done**. On a rest day, no exercise is required. One-off Move/Add workout overrides are respected.
4. **Meditation:** at least 1 minute is recorded.

A gold calendar cell receives a warm golden background/border and a small star, while all previously selected activity symbols remain visible. A monthly **Golden days** total and selected-day completion status are shown.

**Sick days never qualify for gold**, regardless of activities performed: illness is a rest/recovery period, not a missing day or missed goal. A user can still log activities and see them on those dates.

## Progress legend alignment

The five emoji glyphs in the legend now each sit inside a precisely centered wrapper, with a 1 px optical adjustment toward the right inside the original colored circle. The golden-day legend key is a centered star.

## Tests and deployment

- `npm run test:memory-golden`: migration, daily/hour/date reminders, user-entered notification text, Android permission-on-save, cancelling only Memory IDs, golden requirements and rest/sick-day behavior.
- Existing `test:notifications`, `test:progress`, `test:sick-days` and workout Move/Add tests remain part of CI.
- Native Android compilation and Capgo ZIP/checksum are tested by GitHub Actions before publishing OTA version **0.2.6**.
- After publication: **Settings → Reminders & exercise → About & updates → Check for updates**, install 0.2.6 and unlock your vault.
- Test by adding a Memory task with a reminder one hour ahead (Android can deliver it later), then adding one repeating daily reminder with a custom message. Review the notification text on the lock screen.
- For gold, log a journal entry and meditation minutes on a rest day, then mark each due care application done; the date should turn gold.

API reference: https://capacitorjs.com/docs/v8/apis/local-notifications
