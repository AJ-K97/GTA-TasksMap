# GTA-TasksMap

A night-city style map of everything on your plate. Every **Google Calendar event** and **Google Task** becomes a glowing marker on a dark, open-world style map. Anything without a location sits at a **default address** you choose, spread out in a ring so each one stays clickable.

It's a web app first, so it works on a computer and on a phone, and it's set up to be installed to a phone's home screen later (it already has a web app manifest and a service worker).

**Live app:** <https://aj-k97.github.io/GTA-TasksMap/> (once GitHub Pages is switched on, see below). Press **Demo** to look around without signing in.

- 🟨 **Events** are amber diamonds. Events happening right now pulse green.
- 🟦 **Tasks** are cyan circles. Overdue tasks turn red and pulse.
- ⭕ A **dashed ring** means the item had no location and is shown at your default address.
- 🏠 The green house is your default address. Tap **Default address** in the legend to fly there.
- The **☰** button opens the objectives list. Tap an item to fly to it.

Everything runs in your browser. There is no server and no database: the app reads your calendar and tasks with read-only permission, and your settings stay in your browser's local storage.

## Put it online with GitHub Pages (works from a phone)

The app is plain files with no build step, so GitHub Pages can serve it straight from the `main` branch. On a free GitHub plan the repository has to be public first. Both steps work in a phone browser at github.com (the GitHub mobile app doesn't show these settings):

1. Open <https://github.com/AJ-K97/GTA-TasksMap/settings>, scroll to the bottom (**Danger Zone**), tap **Change visibility → Change to public**, and confirm.
2. Open <https://github.com/AJ-K97/GTA-TasksMap/settings/pages>. Under **Build and deployment**, set **Source** to **Deploy from a branch**, then pick branch **main** and folder **/ (root)**, and tap **Save**.
3. Wait a minute or two, then open <https://aj-k97.github.io/GTA-TasksMap/>. The Actions tab shows a "pages build and deployment" run while it publishes.

Every push to `main` updates the live site automatically. The repo has no secrets in it: your Google client ID and default address are typed into the app's Settings and stay in your browser.

## Run it on a computer instead

You need [Node.js](https://nodejs.org) 18 or newer. There are no packages to install.

```bash
git clone https://github.com/AJ-K97/GTA-TasksMap.git
cd GTA-TasksMap
npm start
```

Open <http://localhost:8080> and press **Demo**. The demo uses made-up places around Perth.

## Connect your Google Calendar and Google Tasks

Google only lets an app read your calendar if you register it. This takes about 10 minutes, once. You don't need a credit card, and you don't need an API key.

All of these steps work in a phone browser. Google Cloud Console is cramped on a phone, so if a menu is hard to find, turn on **Desktop site** in your browser's menu (Chrome: ⋮ → Desktop site; Safari: **aA** → Request Desktop Website).

1. **Create a Google Cloud project.** Go to <https://console.cloud.google.com/projectcreate>, name it something like `TasksMap`, and create it.
2. **Turn on the two APIs.** In that project, open **APIs & Services → Library**, then search for and enable:
   - **Google Calendar API**
   - **Google Tasks API**
3. **Set up the consent screen.** Open **APIs & Services → OAuth consent screen** (in newer consoles this is **Google Auth Platform → Branding / Audience**).
   - User type: **External**.
   - App name: anything, for example `TasksMap`. Add your email as the support and developer contact.
   - Leave the app in **Testing** mode, and under **Test users** (Audience) add the Google account(s) whose calendar you want to see.
   - Scopes: you can add `.../auth/calendar.readonly` and `.../auth/tasks.readonly`, or skip this; the app asks for them when you sign in.
4. **Create the OAuth client ID.** Open **APIs & Services → Credentials → Create credentials → OAuth client ID** (or **Google Auth Platform → Clients → Create client**).
   - Application type: **Web application**.
   - **Authorized JavaScript origins**: add `https://aj-k97.github.io` (the GitHub Pages address, without the `/GTA-TasksMap/` part, because an origin is only the start of the address). If you also run it on a computer, add `http://localhost:8080` too.
   - No redirect URI is needed.
   - Copy the **Client ID** (it ends in `.apps.googleusercontent.com`).
5. **Paste it into the app.** Open <https://aj-k97.github.io/GTA-TasksMap/>, press **⚙ Settings**, paste the client ID, type your default address, and save. Settings are kept per browser, so do this once on each device you use.
6. Press **Sign in with Google**. Because the app is in Testing mode, Google shows a "Google hasn't verified this app" screen; that's expected for your own private app. Press **Continue** and allow both permissions.

The client ID is not a secret, but it's tied to your Google Cloud project, so the repo doesn't contain one. If you'd rather not type it into Settings on every device, copy `js/config.example.js` to `js/config.js` and fill it in. `js/config.js` is in `.gitignore`, so it won't be committed.

### What the app can see

| Permission | Why |
| --- | --- |
| `calendar.readonly` | Read your calendars and events in the date range you choose |
| `tasks.readonly` | Read your task lists and open tasks |

The app never creates, changes or deletes anything in your Google account. The sign-in token lives only in memory and is gone when you close the tab. Press **Sign out** to revoke it straight away.

## How locations are worked out

- **Events** use their Location field. Video-call locations (Zoom, Meet, Teams links and similar) count as "no location".
- **Google Tasks has no location field**, so the app looks in the task's title and notes for something that clearly is a place:
  - a labelled line such as `Location: Bunnings Armadale`, `Address: …` or `Where - …`
  - a pin, such as `📍 Fremantle Markets`
  - a street address, such as `12 Smith St, Armadale WA 6112`
- Anything else goes to your default address.

Addresses are turned into map coordinates with OpenStreetMap's free [Nominatim](https://nominatim.org) service. Results are cached in your browser, and lookups are spaced one per second to follow Nominatim's usage policy, so the first load of a busy calendar can take a little while. Later loads are instant. Searches prefer places near your default address. If a place lands in the wrong spot, write a fuller address in the event, then use **Settings → Clear saved place lookups**.

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| Google OAuth client ID | empty | Your client ID from step 4 |
| Default address | empty | Where items without a location appear |
| Days of events to load ahead | 30 | How far ahead to read your calendars |
| Show events that already ended | on | Includes events since yesterday, dimmed |
| Show completed tasks | off | Includes ticked-off tasks, dimmed |

Only calendars that are ticked as visible in Google Calendar (plus your main one) are loaded.

## Hosting it somewhere

This repo is set up for GitHub Pages (see above), but it's plain static files, so any static host works, such as Netlify, Cloudflare Pages or Vercel. Wherever you host it, add that `https://` origin to **Authorized JavaScript origins** in your OAuth client.

To keep it on your phone's home screen, open the live address and use **Add to Home Screen** (Safari: Share button; Chrome: ⋮ menu). It then opens full screen like an app.

## Project layout

```
index.html              Page and HUD layout
css/style.css           Night-city look, markers, panels
js/app.js               Map, UI and the load flow
js/google.js            Google sign-in and read-only Calendar/Tasks calls
js/extract.js           Turns events and tasks into map items; finds addresses in text
js/layout.js            Spreads markers that share a spot into rings
js/geocode.js           Address lookup with caching and rate limiting
js/settings.js          Settings in local storage
js/demo.js              Made-up demo data
js/config.example.js    Optional pre-filled settings (copy to js/config.js)
sw.js, manifest.webmanifest, icons/   Installable web app bits
vendor/leaflet/         Leaflet 1.9.4 map library (BSD-2-Clause)
scripts/serve.js        Zero-dependency local server
tests/                  Unit tests (`npm test`)
```

## Development

```bash
npm test     # runs the unit tests with Node's built-in test runner
npm start    # serves the app at http://localhost:8080
```

The page sets a Content Security Policy that only allows Google sign-in, the Google APIs, Nominatim and the OpenStreetMap tiles. If you add another service, add its address to the policy in `index.html`.

## Ideas for later

- Turn it into a phone app with the same code, using [Capacitor](https://capacitorjs.com).
- Show a route line for today's events in time order.
- Show your live location as the player marker.
- A day scrubber to move through the week.

## Credits

Map data and tiles © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, darkened in the browser with a CSS filter; map library [Leaflet](https://leafletjs.com). The OpenStreetMap tile servers are meant for light, personal use like this; if the app ever gets heavy use, switch to a paid tile provider in `js/app.js`. The visual style is original and uses no artwork, logos or fonts from any game.
