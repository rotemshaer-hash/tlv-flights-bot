# Simple English Telegram release

User superseded saved preferences and subscriptions with direct competition browsing.
- Persistent keyboard contains only 12 competitions; every tap refetches the source.
- No team/league selection is saved; old preferences are cleared on interaction. Scheduled worker drains replies but does not scan/send subscription alerts.
- Recent source feed/page highlights only, bounded to 50 cards. This is not a full historical video archive or a live broadcast service.
- UEFA National Teams combines Nations League and European Qualifiers; FIFA filters official FIFA uploads to national tournaments, excluding club/futsal/esports clips.
- Live source retrieval: both UEFA pages HTTP 200 and 20 direct highlights each; FIFA RSS HTTP 200 and 7 matching recent highlights (2026-11-09). Publishers may require sign-in or region eligibility.
- Correct Resvg fontFiles option replaces unsupported fontBuffers (empty text in production cards). PNG test verifies text changes produce different pixels with system fonts disabled.
- Each photo retains its inline Watch highlights button. Competition keyboard is sent separately. Caption includes direct URL as a fallback.
- Landing/privacy pages are English promotional pages; all browsing is in Telegram.
- Original historical migrations preserved unchanged. No main merge.
