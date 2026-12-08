# nesohq.com/realestate

Property pages. Every page here uses the real estate icon (the house with three windows), so put these lines in
each new page's `<head>`:

```html
<link rel="icon" href="/realestate/icon.svg" type="image/svg+xml">
<link rel="icon" href="/realestate/icon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="/realestate/apple-touch-icon.png">
<meta name="theme-color" content="#0E3B43">
```

Offers from a page's Make an offer form go to HQ › Property offers (`/pub/offer` on hq.nesohq.com); add the
page's key to `OFFER_PROPS` in the HQ worker first.
