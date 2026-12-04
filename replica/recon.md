# Recon map: FatSecret calorie counter (mobile web / PWA)

Scope: the food diary core loop (log food, see calories and macros against a
goal), food search, barcode scan, weight tracking with charts, custom
recipes and saved meals, and one account usable from phone and PC.
For: personal use by the owner, free, no ads, no subscription.
Date: 2026-12-04

Rules followed: public sources only, no app code, no private API, no copy or
assets. Screens below describe *what* each screen does, written fresh.

## Sources

| # | source | URL | notes |
| --- | --- | --- | --- |
| 1 | App Store listing | https://apps.apple.com/app/id347184248 | pitch: food diary, barcode scanner, Health/Fitbit sync; free with IAP |
| 2 | Premium page | https://www.fatsecret.com/Premium | gated: in-depth macro tracking, reports, weekly review, meal planner, recipe logging, custom meals, copy food, water tracking, Smart Food Scan |
| 3 | Independent review | https://calorie-trackers.com/reviews/fatsecret/ | free core with ads; ad intrusiveness complaints |
| 4 | Review roundup (competitor blog, low trust) | https://www.mynetdiary.com/diet-app-scorecard-june-2026.html | upsell popups, billing complaints, Meal Scan paywall |
| 5 | Open Food Facts API docs | https://openfoodfacts.github.io/openfoodfacts-server/api | free, no auth for reads, ODbL (attribution + share-alike) |

No access to the owner's FatSecret account was used. Screens are inferred
from the store listing and reviews; layout details are marked as guesses.

## Core loop

Open today, add a food to a meal, see the day's calories and macros against
the target.

## Screens

| ID | screen | route / how to reach | purpose | key components | states seen |
| --- | --- | --- | --- | --- | --- |
| S01 | Today / dashboard | tab "Hoy" (home) | calories eaten vs goal, macro split, meals of the day | ring/progress, macro bars, meal cards, date switcher | empty day, filled, over goal |
| S02 | Add food (search) | "+" on a meal | find a food: recent, my foods, recipes, online search | search input, tabs, result list | empty query, loading, no results, offline |
| S03 | Food detail / portion | tap a result | choose amount and unit, preview nutrition, add to meal | number input, unit select, nutrition table | per 100 g, per serving, missing data |
| S04 | Barcode scanner | scan button on S02 | read EAN/UPC with the camera, open S03 | camera view, manual code entry | no permission, not found, found |
| S05 | Create custom food | S02 "Crear alimento" or barcode not found | enter a food by hand | form | validation errors |
| S06 | Recipes list | tab "Recetas" | own recipes | list, search | empty, filled |
| S07 | Recipe editor | new / tap recipe | ingredients + servings, nutrition per serving | ingredient rows, totals | empty, filled |
| S08 | Saved meals | S02 tab / from a meal card "Guardar como comida" | reuse a whole meal in one tap | list | empty, filled |
| S09 | Weight / progress | tab "Progreso" | log weight, see trend vs goal, weekly calories chart | input, line chart, bar chart | no data, one point, many |
| S10 | Goals / profile | tab "Ajustes" | sex, age, height, activity, target weight, calorie + macro targets | form, computed TDEE | first run |
| S11 | Account & sync | in S10 | sign in, sync between devices, export/import backup | form, status | signed out, syncing, error |

Desktop (PC) uses the same screens with a wider layout (two columns).

## Flows

```
F01 Log a food from search
    S01 -> (+ on meal) S02 -> type -> S03 -> Add -> S01
    happy path clicks: 4 + typing
    edge: offline (only local/recent foods), food with no kcal, 0 g amount, huge amount

F02 Log a packaged food by barcode
    S01 -> S02 -> scan S04 -> S03 -> Add -> S01
    happy path clicks: 4
    edge: camera denied, browser without BarcodeDetector, code not in database -> S05 prefilled with code

F03 Re-log something eaten before
    S01 -> S02 (Recientes) -> tap -> Add
    happy path clicks: 3   (FatSecret gates "copy food" behind Premium)

F04 Copy yesterday's meal / log a saved meal
    S01 meal menu -> "Copiar de ayer" | S02 tab Comidas -> tap -> S01
    happy path clicks: 2

F05 Build a recipe and log a serving
    S06 -> new S07 -> add ingredients (S02 picker) -> servings -> save -> log from S02 Recetas

F06 Log weight and check the trend
    S09 -> type weight -> save -> chart updates

F07 First run: set goals
    S10 -> profile -> computed calories + macros -> S01

F08 Use the same account on PC
    S11 on phone: sign in -> sync; S11 on PC: sign in -> data appears
    edge: edited on both offline (last write wins per record), deleted on one device
```

## Components

| component | variants | states | used on |
| --- | --- | --- | --- |
| Button | primary, secondary, ghost, danger, icon | default, hover, focus, disabled, loading | all |
| Calorie ring | - | under, at, over goal | S01 |
| Macro bar | protein, carbs, fat | 0, partial, over | S01, S03, S07 |
| Meal card | breakfast, lunch, dinner, snacks | empty, filled | S01 |
| Food row | food, recipe, saved meal | default, swipe/delete | S01, S02, S06, S08 |
| Search field | - | empty, typing, loading | S02, S06 |
| Bottom tab bar (mobile) / side nav (desktop) | - | active | all |
| Date switcher | - | today, past, future | S01 |
| Sheet / dialog | - | open, closed | S03, S04 |
| Chart | line (weight), bar (kcal per day) | no data, data | S09 |
| Toast | info, error | - | all |

## Inferred data model

```
Profile     sex, birth_year, height_cm, activity, goal_weight_kg, kcal_target,
            protein_pct, carbs_pct, fat_pct
            evidence: goals setup in listing; confidence: high
Food        id, name, brand, barcode, per-100g kcal/protein/carbs/fat/fiber/sugar/salt,
            serving_g, serving_label, source (custom | off | builtin)
            evidence: S03, barcode feature; confidence: high
Recipe      id, name, servings, ingredients [{food snapshot, grams}]
            evidence: Premium "recipe logging"; confidence: medium
SavedMeal   id, name, items [{food snapshot, grams}]
            evidence: Premium "custom meals"; confidence: medium
DiaryEntry  id, date (local YYYY-MM-DD), meal (breakfast|lunch|dinner|snack),
            food snapshot (name + per-100g values), grams, created_at
            evidence: S01; confidence: high
WeightEntry id, date, kg
            evidence: weight tracking in listing; confidence: high
```

Relationships: Profile 1-1 user. Diary entries keep a snapshot of the food so
editing or deleting a food never changes past days.

## Feature matrix

See `features.csv`. Must: 13, should: 9, could: 5, skip: 6.

## Out of scope (cannot or should not be cloned)

- FatSecret's food database (theirs). Replaced by Open Food Facts (open, ODbL) + a
  small built-in list of basic foods + custom foods.
- Community, challenges, professional/dietitian network (their network).
- AI photo/voice food recognition (needs a paid model API).
- Health / Fitbit / Google Fit sync (native-only APIs).
- Exercise and water tracking (owner did not ask for them).
- Ads and paid tiers.

## Size

Screens 11, flows 8, entities 6. Hard parts: barcode scanning in a browser
on all phones, offline-first data with sync between two devices, nutrition
data quality from Open Food Facts. Size: M (one solid build session for the
core, polishing after).
