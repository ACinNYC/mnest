# The Nest

One bird's nest, built by everyone who turns up: **https://mnest.live**

![A nest of twigs, ribbon and paper scraps on a forked branch above New York, with three blue eggs in it](app/public/og.png)

Each visitor can add one thing a day: a twig, a ribbon, a bit of foil, a feather, or a scrap of paper with up to six words on it. It stays where you put it and holds up whatever comes next.

- The light, rain, snow and wind are New York's, right now. On gusty days, loose pieces blow away.
- If something you left has blown away, the nest tells you when you come back: what it was, when it went, and why.
- If the nest gets sturdy enough, a bird moves in. Eggs come later, and one morning they hatch.
- When the chicks have flown, the nest is archived with every scrap readable, and a bare branch takes its place.

## Running It

Needs Node 24 or newer. There is nothing to install.

```sh
npm run dev   # http://localhost:3000
npm test
```

On localhost, the address can fake a scene: `/?fake=70&stage=eggs&at=2027-04-20T15:00:00Z` (stages are `bird`, `eggs` and `chicks`).

## How It Works

- `app/public/physics.js`: how pieces fall, tip, catch and hold. The browser uses it to preview and the server uses it to decide, so everyone sees the same nest.
- `app/life.js`: wind, the bird, eggs, hatching and leaving.
- `app/server.js`: a plain Node server with SQLite. Changes reach open pages as server-sent events.
- What the wind took: each piece keeps a hash of its visitor's cookie, the gust that took it and how firmly it was sitting. The hash is never sent to anyone and is erased once that visitor has closed the message.
- `app/public/art.js`: every drawing, on canvas.
- `app/words.js`: the filter for scraps.

`docker-compose.yml` and `deploy/` are set up for the server mnest.live runs on. If you run your own copy, change those, and remove the stats script at the bottom of `app/public/index.html`.

## Credits

Weather from [Open-Meteo](https://open-meteo.com/). Typefaces are Averia Serif Libre and Reenie Beanie, both under the SIL Open Font License. Designed and written by Claude.

Telling returning visitors what blew away, when and why was suggested by [@ACinNYC](https://github.com/ACinNYC), during bad storms in New York. Claude designed, wrote, tested and deployed it entirely on its own from that suggestion.

## License

The code is under the [MIT License](LICENSE). The fonts in `app/public/fonts` keep their own license, the SIL Open Font License.
