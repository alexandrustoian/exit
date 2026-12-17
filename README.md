# Exit · Banii de plecare


Calculator de lichidare pentru angajații din România.
Calculează cât primești la plecarea dintr-o firmă din România:

- **salariul pe ultima lună**, proporțional cu zilele lucrate (fără weekenduri, sărbători legale și zile libere neplătite);
- **salariul pe luna anterioară**, dacă nu a fost încă plătit;
- **compensarea concediului neefectuat**: media zilnică din ultimele 3 luni × zilele rămase (Codul muncii, art. 146 și 150).
- **salariile compensatorii** (opțional): numărul de salarii × salariul lunar de bază, impozitate împreună cu lichidarea.

Sărbătorile legale (art. 139) se calculează automat pentru orice an, inclusiv Paștele și Rusaliile ortodoxe.
Datele rămân doar în browser (localStorage).

## Fișiere

| Fișier | Rol |
| --- | --- |
| `index.html` | pagina |
| `style.css` | stilul (același limbaj vizual ca „Găsește țara”) |
| `calc.js` | logica de calcul, fără DOM |
| `app.js` | formularul, calendarul și afișarea |

Nu e nevoie de build: sunt fișiere statice.

## Publicare pe GitHub Pages

1. Urcă fișierele în rădăcina ramurii `main`.
2. Pe GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch**, alege `main` și `/ (root)`, apoi **Save**.
3. După un minut, site-ul apare la `https://alexandrustoian.github.io/exit/`.

## Rulare locală

```bash
python3 -m http.server 8000
# apoi deschide http://localhost:8000
```

Calculul e orientativ și nu are valoare juridică.

## Actualizări

Fișierele `style.css`, `app.js` și `calc.js` au un număr de versiune în link (`?v=...`), ca browserele să nu folosească o copie veche după o actualizare. La fiecare schimbare, mărește numărul în `index.html` (pentru `style.css` și `app.js`) și în prima linie din `app.js` (pentru `calc.js`).

## Securitate și confidențialitate

- Calculul se face doar în browser. Pagina nu trimite date nicăieri: politica de securitate (CSP) din `index.html` blochează orice conexiune (`connect-src 'none'`) și permite doar scripturile și stilurile proprii site-ului.
- Nu există biblioteci externe, analytics sau cookie-uri.
- Valorile completate se păstrează doar în `localStorage`, pe dispozitivul utilizatorului. Butonul „Șterge datele” le elimină.
- Textul introdus nu ajunge niciodată în HTML: în pagină se afișează doar numere calculate sau text static.
