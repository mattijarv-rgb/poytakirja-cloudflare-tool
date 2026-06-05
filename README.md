# Pöytäkirjatiivistelmätyökalu

Pöytäkirjatiivistelmätyökalu on Cloudflare Pages + Functions -MVP. Käyttäjä voi liittää pöytäkirjan PDF-linkin tai ladata PDF-tiedoston, ja työkalu palauttaa tiiviin HTML-fragmentin WordPressiin kopioitavaksi.

Työkalu ei julkaise mitään automaattisesti WordPressiin tai muualle.

## Tiedostorakenne

```text
public/
  index.html
  styles.css
  app.js

functions/
  api/
    summarize.js

README.md
```

## Cloudflare Pages -asetukset

Käytä Cloudflare Pagesissa seuraavia asetuksia:

- Framework preset: None
- Build command: tyhjä
- Build output directory: public

## OpenAI-asetukset

Lisää OpenAI API -avain Cloudflare Pagesin projektiasetuksissa kohtaan environment variables / secrets.

Muuttujan nimi:

```text
OPENAI_API_KEY
```

Avainta ei saa lisätä frontend-koodiin, README-tiedostoon tai julkiseen versionhallintaan.

Jos mallia halutaan vaihtaa, lisää samaan paikkaan muuttuja:

```text
OPENAI_MODEL
```

Jos `OPENAI_MODEL` puuttuu, Function käyttää oletuksena mallia `gpt-5.4-mini`.

## Käyttö

1. Avaa sivu Cloudflare Pagesissa.
2. Liitä PDF-linkki tai lataa PDF-tiedosto.
3. Paina `Tee tiivistelmä`.
4. Tarkista tekstialueelle ilmestyvä HTML.
5. Kopioi HTML WordPressiin tai lataa se `.html`-tiedostona.

Jos annat sekä PDF-linkin että PDF-tiedoston, työkalu käyttää ensisijaisesti tiedostoa.

## Tarkistus ennen julkaisua

Ihmisen pitää tarkistaa ennen julkaisua pykälänumerot, nimet, päivämäärät, euromäärät ja jatkokäsittelyyn menevät asiat.

## Tietojen käsittely

PDF-tiedostoja ei tallenneta pysyvästi. Ladattu PDF luetaan vain pyynnön käsittelyä varten ja lähetetään OpenAI API:lle tiivistelmän tuottamista varten.

Työkalu ei käytä tietokantaa, evästeitä, analytiikkaa tai ulkoisia CDN-kirjastoja.

## Vianmääritys

`Could not detect a directory containing static files` tarkoittaa yleensä, että Build output directory ei ole `public` tai `public/index.html` puuttuu.

Älä käytä deploy commandia `npx wrangler deploy` Cloudflare Pages -projektissa. Cloudflare Pages julkaisee projektin Pages-asetusten perusteella.
