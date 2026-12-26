# Your own Garmin server

Garmin does not answer web pages. This small server does it for you: the VO-2SS web app asks your server, your
server asks Garmin, and the data goes straight through. Everybody runs their own, with their own key.

- It can only read, and only the data that VO-2SS needs.
- It stores nothing and logs nothing. Garmin's temporary token stays in memory.
- Without your password it gives nothing, and only the VO-2SS page may use it from a browser.
- It runs at Cloudflare. They store your key encrypted, and your data passes through their computers.

When it works, fill in its address and password in the web app, under Settings, Your data, Garmin.

## Set it up

You need a free [Cloudflare account](https://dash.cloudflare.com/sign-up), a
[Garmin key](https://connect.garmin.com/app/settings/personalApiToken) and [Node.js](https://nodejs.org) 22 or
newer. Run these in this folder, on a Mac or Linux:

```bash
npm ci
npx wrangler login
npx wrangler deploy
```

The last one shows the address of your server. The first time it asks you to choose a name for your addresses.

Then give it your key. Nothing you paste shows on the screen:

```bash
npx wrangler secret put GARMIN_KEY
```

Make a password and give it to the server too:

```bash
mkdir -p ~/.vo2ss && (umask 077; openssl rand -hex 24 > ~/.vo2ss/server-password)
npx wrangler secret put PASSWORD < ~/.vo2ss/server-password
```

Test it, with your own address:

```bash
curl -H "Authorization: Bearer $(cat ~/.vo2ss/server-password)" https://vo2ss-garmin.YOUR-NAME.workers.dev/check
```

`{"ok":true}` means that it works.

## If something is wrong

| Answer | What to do |
|---|---|
| `setup` | A secret is missing, or the password has fewer than 20 characters |
| `password` | The password in the app is not the one on the server |
| `key` | Your Garmin key has expired. Make a new one and run `npx wrangler secret put GARMIN_KEY` again |
| `slow` | Garmin asks to wait. Try again later |
| `origin` | The web page is not in `APP_ORIGIN` in `wrangler.jsonc` |

To stop, run `npx wrangler delete` and remove the key at Garmin.

## What it answers

All questions are `GET`, with your password in the `Authorization` header. Days look like `2026-12-26`.

| Question | Answer |
|---|---|
| `/check` | If the key works |
| `/garmin/activities?start=…&end=…&from=0&limit=50` | A list of activities |
| `/garmin/file/ID` | The original file of one activity, in a zip |
| `/garmin/sleep?start=…&end=…` | Also `hrv`, `body_battery`, `summary`, `vo2max` and `weight`. At most 31 days |
| `/garmin/heart_rate?day=…` | Heart rate through one day |

Run the tests with `npm test`. They need no key and no internet.
