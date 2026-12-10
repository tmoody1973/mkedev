# Learning log

Dated entries. Each answers three questions: what did we expect, what happened, what do we now believe.

## 2026-12-09: Chat broke, and the cause was not the code

**What we expected.** Chat was broken because Google had retired models that the code still named.

**What happened.** Some models had indeed been retired, but that was not why chat failed. The account was out of prepaid credit. After a funded key was added, some features stayed broken because the code read the key under two names. Finding the real cause took direct test calls to Google, because the app's own error said nothing useful.

**What we now believe.**
- When a paid service fails, check billing and credentials before reading code.
- An error message that hides the reason costs more than the outage.
- One name for one secret.
- A backup that silently takes over can hide a broken first choice, so a fallback, a backup model the app switches to, should always leave a trace.

## 2026-12-09: The new image model rejected the old request

**What we expected.** The new image model, Nano Banana 3, would accept the app's old image request unchanged.

**What happened.** It rejected one setting (max output tokens). The backup image model made the picture instead, so the screen looked fine. We only noticed because the shared caller now logs when it falls back.

**What we now believe.** "A picture came back" is not proof the intended model made it. Read which model answered.
