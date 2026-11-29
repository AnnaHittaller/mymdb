# MyMDb - Your Personal Movie & TV Watchlist

MyMDb helps you keep your **must-watch list** for movies and TV shows in one place. Discover titles from [TMDB](https://www.themoviedb.org/), organize them into lists, browse with rich filters, and stay on top of trending and upcoming releases. Signed-in users get personalized recommendations, content-preference settings, and a PWA you can install for offline-friendly access to your library.

Enjoy exploring and managing your watchlist with MyMDb! If you have any questions or feedback, feel free to reach out.

## Demo

You can try out and use the app on the following link:
[mymdb.eu](https://www.mymdb.eu)

## Features

- **Accounts and sign-in:** Email/password registration, Google sign-in, password reset, optional linking of Google to a password, and account deletion from profile.

- **Movies and TV shows:** Search and open detail pages for both media types—overview, cast, ratings, recommendations, and trailer playback (with cookie consent where required).

- **Lists:** Built-in **My Movies** and **Watch Next** lists, plus custom lists you can create, rename, filter, and delete. **Collaborative lists** let signed-in members edit one shared list together (invite link, up to five editors); see [`docs/features/collaborative-lists.md`](docs/features/collaborative-lists.md).

- **Browse and discover:** Authenticated browse flow with filters (genre, year, rating, sort, cast, keywords, and more), recent searches, and library-style filtering on list pages.

- **Home and trends:** Hero carousel for trending titles, cards for trending movies and TV, and a **Coming soon** section that respects your catalog preferences when signed in.
 
- **Sharing:** Publish a list snapshot and share a link so others can view it when signed in.

- **Trigger warnings:** Choose topics to watch for in profile; movie and TV detail pages can show related content notes powered by [Does the Dog Die?](https://www.doesthedogdie.com/).

- **Profile and personalization:** UI language (English, Deutsch, Magyar), accent theme colors, and recommendation/catalog preferences.

- **Installable PWA:** Add MyMDb to your home screen from profile when your browser supports it.

## Tech Stack

**To make things work:** Nuxt 4 with Nitro, Firebase Auth and Firestore (nuxt-vuefire / VueFire), server-side TMDB integration, Zod validation, and `@nuxtjs/i18n`.

**To make things look nice:** Nuxt UI v4, Tailwind CSS v4, Formkit Auto-Animate, and `@vite-pwa/nuxt` for the progressive web app shell.

## Screenshots

<div  style="display: flex; flex-wrap: wrap; justify-content: start; align-items: center;">

<img src="https://res.cloudinary.com/dgum1eu6e/image/upload/v1707906399/MyMDb_screenshot5_ackt06.jpg" height="500" alt="App Screenshot">

<img src="https://res.cloudinary.com/dgum1eu6e/image/upload/v1707906399/MyMDb_screenshot4_ctatpb.jpg" height="500" alt="App Screenshot">

<img src="https://res.cloudinary.com/dgum1eu6e/image/upload/v1707906399/MyMDb_screenshot_zgwu4p.jpg" height="500" alt="App Screenshot">

<img src="https://res.cloudinary.com/dgum1eu6e/image/upload/v1707906399/MyMDb_screenshot3_rsjewt.jpg" height="500" alt="App Screenshot">

<img src="https://res.cloudinary.com/dgum1eu6e/image/upload/v1707906399/MyMDb_screenshot2_ee2v4k.jpg" height="500" alt="App Screenshot">

<img src="https://res.cloudinary.com/dgum1eu6e/image/upload/v1707829251/MyMDb_screenshot_4_qgcnze.jpg" height="500" alt="App Screenshot">

</div>

## Acknowledgements

- [TMDB](https://www.themoviedb.org/) for the movie and TV metadata and artwork API.
- [Does the Dog Die?](https://www.doesthedogdie.com/) for content sensitivity and trigger-warning data.
