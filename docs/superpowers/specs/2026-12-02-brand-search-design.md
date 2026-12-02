# Bike brand search on the team page — design

Date: 2026-12-02 · Size: small change

## Intent

A fan thinks of a bike brand ("Canyon"), not a team, and wants every team riding it.
Answer that from the existing team search, without adding a third search to the landing page.

## Goals / non-goals

- Goal: typing a bike brand in `teams.html` suggests the brand ("Canyon · 5 teams"); choosing it lists those teams.
- Non-goal: other equipment brands (groupsets, wheels, tyres…) — free-text fields, fuzzy matches. Decided: bike brands only.
- Non-goal: AI / full-sentence search — parked as a later idea (needs a key-holding proxy, rate limit, running cost).
- Non-goal: brand-level stats (combined stage wins etc.).
- Anti-goal: any change to the landing page.

## Approaches

1. **Extend the team search (picked).** Same box matches team names and `bike` values from `data/2026/team-equipment.json`, which the page already loads. No new data, fetch or page.
2. New brand search page. Rejected: a third entry on the landing page, duplicates the search UI.
3. Separate brand filter control on the team page. Rejected: more UI for the same lookup the box can do.

## Design

- Brands come from the `bike` field of the equipment list, grouped case-/accent-insensitively (`Cervélo` = `cervelo`).
- Suggestions: team matches as today, plus brand matches shown as "<Brand> · N teams" (localised fi/en/fr).
- Choosing a brand shows a result list: one row per equipment entry with that bike — team name, men's/women's marked, bike models — each linking to that team's existing view (`teams.html?q=<team>`).
- URL (my call): `?brand=<Brand>` so a brand view can be linked and reloaded; `?q=` keeps working as before.
- Team view unchanged.

## Left to the builder

Exact markup/CSS (reuse existing `teams.css` classes), test cases in `test/teams.test.ts`.
If an equipment entry's team name doesn't match a team in the race data, still list it, without a link.
