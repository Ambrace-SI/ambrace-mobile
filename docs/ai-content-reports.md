# Reports of what Ambrace said (AMBRACE-114)

Google Play asks apps with AI-made content to let people report it without
leaving the app, and for those reports to reach someone who acts on them.

## Where a student reports

- **Live viva:** the flag at the top right. The viva keeps going while the
  sheet is open. The app does not move on to the report until the sheet is
  closed.
- **Report screen:** "Report a problem" under the report.
- **A viva left before it ended:** "Report a problem with this viva" on the
  empty state.

The student picks one reason: a fact was wrong, it was rude or unkind, it made
them uncomfortable, or something else. From the report screen they also say
whether it was in the conversation or in the report. There is nothing to type.

## What is sent

One PostHog event, `ai_content_reported` (typed in
`src/lib/analytics/events.ts`):

| Property          | Value                                                                |
| ----------------- | -------------------------------------------------------------------- |
| `viva_session_id` | the viva                                                             |
| `reason`          | `wrong`, `inappropriate`, `unsafe` or `other`                        |
| `where`           | `live` or `report`                                                   |
| `at_seconds`      | live viva only: how far in the student was when they tapped the flag |

No note and nothing typed, so nothing a student writes leaves the phone. Like
every event, it goes to the student's PostHog person (its distinct id is the
student's user id). The student is thanked unless PostHog could not start or refused
the event; then the sheet says it couldn't send and keeps their choice. This
is not proof of delivery. A report made offline is queued on the phone and sent
later. PostHog does drop a batch that its server keeps refusing (after three
retries, or on a 4xx), and the oldest events once 1,000 are waiting, so a
report can be lost during a long PostHog outage.

The entry points appear only when analytics is on (a PostHog key is built
into the app). Without analytics a report would go nowhere, so none is
offered. A release build must therefore have `EXPO_PUBLIC_POSTHOG_KEY` and
`EXPO_PUBLIC_POSTHOG_HOST` in its EAS environment: without them it has no way
to report, which fails Play's rule.

## How a report reaches a person

This is set up in the PostHog project, not in the app:

1. Add a realtime destination (Data pipelines → Destinations), such as Slack
   or a webhook, filtered to the event `ai_content_reported`. Each report is
   then sent as it arrives, not once per alarm.
2. To read what Ambrace said, open the items in DynamoDB
   (`ambrace-<env>-sessions`) with partition key `USER#<the event's distinct
id>`: sort key `SESSION#<viva_session_id>` holds the viva and its written
   report, and `TRANSCRIPT#<viva_session_id>` the conversation. A viva left
   before it ended has no transcript.
3. To list every report, run an Events or SQL query in PostHog on
   `ai_content_reported`.

## Open points

- **Consent (AMBRACE-100).** When students or parents can turn analytics off,
  decide whether this event is exempt. It is something the student chose to
  send, not tracking. If it is not exempt, the report entry points disappear
  with analytics, and Play's rule needs another way to report.
- **Account deletion.** Deleting an account does not delete its PostHog
  events. The event holds only fixed choices and a viva id.
- **Web.** The web app has no way to report yet. That is a follow-up.
