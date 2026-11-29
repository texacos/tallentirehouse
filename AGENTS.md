# Architecture rules
- Send contact notifications through the managed email template helper imported inside the server handler; keep the recipient fixed and persist enquiries before attempting delivery so failures do not lose messages.
- Keep `/lovable/` service routes outside application redirects and guards because they authenticate their own callers.