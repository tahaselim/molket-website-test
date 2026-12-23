# MolKet website — plain HTML version

No build step. What you see in this folder is exactly what goes online.

## Pages
| File | Page |
|---|---|
| `index.html` | Home (Hero, Memberships, About, Services, Videos, How it works, Team, Contact) |
| `projects.html` | Projects (Reference Projects, Research & Open Source) |
| `news.html` | News & Events |
| `molecular-workflow.html` | The four-stage workflow diagram, rebuilt responsive (styles in `assets/workflow.css`), linked from How It Works |
| `usecases.html`, `pp.html` | Older standalone pages, unchanged |

## Editing
- **Text:** open the page in any editor and change the English text directly.
- **French / Dutch:** `assets/translations.js` maps each English sentence to its FR and NL version.
  If you change an English sentence, change its key there too (or add a new entry):
  ```js
  "New English sentence": { "fr": "Nouvelle phrase", "nl": "Nieuwe zin" },
  ```
  Text without an entry stays in English when a visitor picks FR or NL.
- **New news item / project:** copy an existing `<article>` (news.html) or card (projects.html), paste it, and edit.
- **Menu and footer:** these are repeated in each of the three pages — make the same change in all three.
- **Images:** photos and logos live in `images/`. Put a new file there and use `<img src="images/name.jpg" ...>`.
  (Favicons and `apple-touch-icon.png` stay in the main folder, where browsers expect them.)
- **Styling:** pages use Tailwind CSS classes compiled into `assets/site.css`. Classes already used on the site
  work anywhere; a class used nowhere else on the site may not exist in that file.
- **Chatbot:** questions and answers are in `assets/chatbot.js` (`suggestedQuestions`, `knowledgeBase`).

## Preview
Double-click `index.html`, or run `python3 -m http.server` in this folder and open http://localhost:8000.

## Publish (GitHub Pages, molket.io)
This folder: `/Users/tahaselim/Documents/TSprime/master_work/MolKet/website/new_html_website`

Run from the old `Molket-test` folder (it has the gh-pages tool installed):
```
cd "/Users/tahaselim/Documents/TSprime/master_work/MolKet/Linux_matters/new_website_sourcecode/Molket-test-git/Molket-test"
npx gh-pages -d "/Users/tahaselim/Documents/TSprime/master_work/MolKet/website/new_html_website"
```
`CNAME` (molket.io) is included, so the custom domain keeps working.
After switching, don't run `npm run deploy` in the old folder: it would put the old React version back online.

## Home page look (December 2026)
- `assets/home.css`: layout and styling of the home page only. Logo colours are defined at the top.
- `assets/workflow.css`: styling of the molecular-workflow page (stages stack on phones, 2x2 on tablets, one row on desktops).
- `assets/hero.js`: the live wave-packet simulation behind the headline (He scattering off CO2, simplified 2D model).
- Memberships (QuIC, QED-C): section `id="memberships"` in `index.html`.
- Font: Commissioner, self-hosted in `assets/` (SIL Open Font License).
